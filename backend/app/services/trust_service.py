"""Anti-Abuse: Kullanici guvenilirlik skoru ve kademeli talep limiti servisi (C1-C3).

Tasarim ilkeleri (TODO_REVIEW.md):
1. Minimum ornek sarti: En az 4 talep olmadan isaretleme (WATCH / RESTRICTED) yapilmaz.
2. Yalnizca dusuk eslesme skoru yetmez; red orani ve yanlis dogrulama cevabi baskindir.
3. Kademeli yaptirim: NONE (5/gun) -> WATCH (2/gun, yalnizca bulana uyari) -> RESTRICTED (1/gun).
4. Basarili teslimler riski dusurur ve guven skorunu toparlar.
5. 003_rls_custody_and_trust.sql henuz calistirilmadiysa users tablosu guncellemesi sessizce atlanir.
"""

from datetime import datetime, timezone
from typing import Any

from fastapi import HTTPException
from supabase import Client

from app.schemas import TrustFlagStatus, UserTrustOut

MIN_CLAIMS_FOR_FLAG = 4
WATCH_RISK_THRESHOLD = 0.60
RESTRICTED_RISK_THRESHOLD = 0.80

DAILY_CLAIM_LIMITS: dict[TrustFlagStatus, int] = {
    "NONE": 5,
    "WATCH": 2,
    "RESTRICTED": 1,
}


def _clamp(value: float, low: float = 0.0, high: float = 1.0) -> float:
    return max(low, min(high, value))


def _is_same_utc_day(raw_ts: Any, today_iso: str) -> bool:
    if raw_ts is None:
        return False
    return str(raw_ts)[:10] == today_iso


def compute_user_trust(sb: Client, user_id: str, persist: bool = False) -> UserTrustOut:
    """Compute trust score, flag status and daily claim limit from claim history."""
    claims_res = (
        sb.table("claims")
        .select("id,match_id,claimer_id,verification_answer,status,resolved_at,created_at")
        .eq("claimer_id", user_id)
        .execute()
    )
    claims = claims_res.data or []

    today_iso = datetime.now(timezone.utc).date().isoformat()
    today_claims_count = sum(1 for c in claims if _is_same_utc_day(c.get("created_at"), today_iso))

    claims_total = len(claims)
    claims_rejected = sum(1 for c in claims if c.get("status") == "REJECTED")
    claims_successful = sum(1 for c in claims if c.get("resolved_at") is not None)

    match_scores: list[float] = []
    wrong_answers = 0

    for c in claims:
        match_id = str(c.get("match_id") or "")
        match_score: float | None = None
        has_question = False
        if match_id:
            m_res = (
                sb.table("matches")
                .select("id,found_item_id,total_score")
                .eq("id", match_id)
                .limit(1)
                .execute()
            )
            if m_res.data:
                m_row = m_res.data[0]
                if m_row.get("total_score") is not None:
                    match_score = float(m_row["total_score"])
                    match_scores.append(match_score)
                found_id = str(m_row.get("found_item_id") or "")
                if found_id:
                    fi_res = (
                        sb.table("items")
                        .select("id,verification_question")
                        .eq("id", found_id)
                        .limit(1)
                        .execute()
                    )
                    if fi_res.data:
                        q_text = (fi_res.data[0].get("verification_question") or "").strip()
                        has_question = bool(q_text)

        if c.get("status") == "REJECTED":
            ans = (c.get("verification_answer") or "").strip()
            if has_question or ans:
                wrong_answers += 1

    if claims_total < MIN_CLAIMS_FOR_FLAG:
        trust_score = max(70, min(100, 100 - 8 * claims_rejected + 3 * claims_successful))
        flag_status: TrustFlagStatus = "NONE"
        abuse_risk = 0.0
        reason = (
            f"Minimum {MIN_CLAIMS_FOR_FLAG} talep şartı henüz dolmadı "
            f"({claims_total}/{MIN_CLAIMS_FOR_FLAG}); işaretleme yapılmadı."
        )
    else:
        rejection_rate = claims_rejected / claims_total
        avg_match_score = sum(match_scores) / len(match_scores) if match_scores else 0.5
        wrong_answer_rate = wrong_answers / claims_total

        raw_risk = (
            0.50 * rejection_rate
            + 0.30 * (1.0 - _clamp(avg_match_score))
            + 0.20 * wrong_answer_rate
        )
        abuse_risk = round(_clamp(raw_risk - 0.08 * claims_successful), 4)
        trust_score = int(round((1.0 - abuse_risk) * 100))

        if abuse_risk >= RESTRICTED_RISK_THRESHOLD:
            flag_status = "RESTRICTED"
            reason = (
                f"Yüksek risk ({round(abuse_risk * 100)}%): "
                f"{claims_rejected}/{claims_total} talep reddedildi, "
                f"günlük talep limiti {DAILY_CLAIM_LIMITS['RESTRICTED']} ile sınırlandı."
            )
        elif abuse_risk >= WATCH_RISK_THRESHOLD:
            flag_status = "WATCH"
            reason = (
                f"Dikkat durumu ({round(abuse_risk * 100)}%): "
                f"{claims_rejected}/{claims_total} talep reddedildi, "
                f"günlük talep limiti {DAILY_CLAIM_LIMITS['WATCH']} olarak güncellendi."
            )
        else:
            flag_status = "NONE"
            reason = (
                f"Normal güven durumu (risk %{round(abuse_risk * 100)}, "
                f"{claims_successful} başarılı teslim)."
            )

    daily_limit = DAILY_CLAIM_LIMITS[flag_status]

    if persist:
        try:
            sb.table("users").update(
                {
                    "trust_score": trust_score,
                    "flag_status": flag_status,
                    "claims_total": claims_total,
                    "claims_rejected": claims_rejected,
                    "claims_successful": claims_successful,
                }
            ).eq("id", user_id).execute()
        except Exception:
            # 003_rls_custody_and_trust.sql henuz calistirilmadiysa sessizce devam et
            pass

    return UserTrustOut(
        user_id=user_id,
        trust_score=trust_score,
        flag_status=flag_status,
        abuse_risk=abuse_risk,
        claims_total=claims_total,
        claims_rejected=claims_rejected,
        claims_successful=claims_successful,
        daily_claim_limit=daily_limit,
        today_claims_count=today_claims_count,
        reason=reason,
    )


def enforce_claim_rate_limit(sb: Client, user_id: str) -> UserTrustOut:
    """Block excessive daily claim attempts with HTTP 429 when limit is reached."""
    trust = compute_user_trust(sb, user_id, persist=False)
    if trust.today_claims_count >= trust.daily_claim_limit:
        raise HTTPException(
            status_code=429,
            detail=(
                f"Günlük sahiplik talebi limitinize ({trust.daily_claim_limit}) ulaştınız. "
                f"Durum: {trust.flag_status}. Lütfen yarın tekrar deneyin."
            ),
        )
    return trust


def build_claimer_warning(trust: UserTrustOut) -> str | None:
    """Return a finder-facing caution message when claimer is WATCH or RESTRICTED."""
    if trust.flag_status == "RESTRICTED":
        return (
            f"Dikkat: Bu kullanıcının güven puanı düşük ({trust.trust_score}/100, Kısıtlı). "
            f"{trust.claims_rejected}/{trust.claims_total} önceki talebi reddedildi."
        )
    if trust.flag_status == "WATCH":
        return (
            f"Uyarı: Bu kullanıcı izleme listesinde ({trust.trust_score}/100). "
            f"Doğrulama cevabını dikkatle kontrol edin."
        )
    return None
