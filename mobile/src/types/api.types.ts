export type ItemType = 'LOST' | 'FOUND';
export type ItemStatus = 'ACTIVE' | 'CLAIMED' | 'RESOLVED';
export type ClaimStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type CustodyType = 'WITH_FINDER' | 'BUILDING_DESK' | 'CAMPUS_SECURITY';
export type TrustFlagStatus = 'NONE' | 'WATCH' | 'RESTRICTED';

export interface LocationPoint {
  name: string;
  latitude: number;
  longitude: number;
}

export interface CampusLocation {
  id: number;
  name: string;
  zone_code: string;
  latitude: number;
  longitude: number;
}

export interface UserProfile {
  id: string;
  full_name: string;
  email: string;
  is_campus_verified: boolean;
  avatar_url?: string | null;
  trust_score?: number;
  flag_status?: TrustFlagStatus;
  created_at?: string | null;
}

export interface PublicOwner {
  id: string;
  full_name: string;
  is_campus_verified: boolean;
}

export interface ClaimParty {
  id: string;
  full_name: string;
  is_campus_verified: boolean;
  avatar_url?: string | null;
  trust_score?: number;
  flag_status?: TrustFlagStatus;
  trust_warning?: string | null;
}

export interface UserTrustSummary {
  user_id: string;
  trust_score: number;
  flag_status: TrustFlagStatus;
  abuse_risk: number;
  claims_total: number;
  claims_rejected: number;
  claims_successful: number;
  daily_claim_limit: number;
  today_claims_count: number;
  reason: string;
}

export interface ItemInput {
  id?: string | null;
  type: ItemType;
  title: string;
  description?: string | null;
  main_category: string;
  sub_category?: string | null;
  color?: string | null;
  brand?: string | null;
  location?: LocationPoint | null;
  event_date: string;
  photo_url?: string | null;
}

export interface ItemCreatePayload {
  type: ItemType;
  title: string;
  description?: string | null;
  main_category: string;
  sub_category?: string | null;
  color?: string | null;
  brand?: string | null;
  location_id?: number | null;
  event_date: string;
  photo_url?: string | null;
  verification_question?: string | null;
  custody_type?: CustodyType;
  custody_note?: string | null;
}

export interface ItemUpdatePayload {
  title?: string;
  description?: string | null;
  main_category?: string;
  sub_category?: string | null;
  color?: string | null;
  brand?: string | null;
  location_id?: number | null;
  event_date?: string;
  photo_url?: string | null;
  verification_question?: string | null;
  custody_type?: CustodyType;
  custody_note?: string | null;
}

export interface ItemRecord {
  id: string;
  user_id: string;
  type: ItemType;
  status: ItemStatus;
  title: string;
  description?: string | null;
  main_category: string;
  sub_category?: string | null;
  color?: string | null;
  brand?: string | null;
  location_id?: number | null;
  location?: CampusLocation | null;
  owner?: PublicOwner | null;
  event_date: string;
  photo_url?: string | null;
  has_verification_question: boolean;
  verification_question?: string | null;
  custody_type?: CustodyType;
  custody_note?: string | null;
  created_at?: string | null;
}

export interface FieldScoreDetail {
  score: number;
  weight_used: number;
  reason: string;
}

export interface MatchResult {
  total_score: number;
  percentage: number;
  confidence_ratio: number;
  decision: 'NOTIFY' | 'CANDIDATE' | 'IGNORE';
  algorithm_version: string;
  breakdown: Record<string, FieldScoreDetail>;
}

export interface HealthResponse {
  status: string;
  service: string;
  campus?: string;
  version: string;
  matching_engine: string;
  v2_hybrid_ready?: boolean;
  clip_runtime_available?: boolean;
  clip_runtime_enabled?: boolean;
  supabase_configured: boolean;
}

export interface ItemFilterParams {
  type?: ItemType;
  main_category?: string;
  location_id?: number;
  status?: ItemStatus | 'ALL';
  q?: string;
  mine?: boolean;
  limit?: number;
  offset?: number;
}

export interface PhotoAssetInput {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
  base64?: string | null;
}

export interface ItemMatchRecord {
  id: string;
  lost_item_id: string;
  found_item_id: string;
  total_score: number;
  percentage: number;
  confidence_ratio: number;
  decision: 'NOTIFY' | 'CANDIDATE' | 'IGNORE';
  algorithm_version: string;
  status: 'PENDING' | 'DISMISSED' | 'CONFIRMED';
  score_breakdown: Record<string, FieldScoreDetail>;
  counterpart_item?: ItemRecord | null;
  created_at?: string | null;
}

export interface NotificationRecord {
  id: string;
  user_id: string;
  match_id?: string | null;
  target_item_id?: string | null;
  counterpart_item_id?: string | null;
  percentage?: number | null;
  title: string;
  body: string;
  is_read: boolean;
  created_at?: string | null;
}

export interface ClaimRecord {
  id: string;
  match_id: string;
  claimer_id: string;
  finder_id: string;
  claimer?: ClaimParty | null;
  finder?: ClaimParty | null;
  lost_item?: ItemRecord | null;
  found_item?: ItemRecord | null;
  verification_question?: string | null;
  verification_answer?: string | null;
  status: ClaimStatus;
  handover_code?: string | null;
  is_resolved: boolean;
  resolved_at?: string | null;
  last_message?: string | null;
  last_message_at?: string | null;
  last_message_sender_id?: string | null;
  message_count?: number;
  created_at?: string | null;
}

export interface ClaimMessageRecord {
  id: string;
  claim_id: string;
  sender_id: string;
  sender_name?: string | null;
  content: string;
  created_at?: string | null;
}

export interface LocationHotspotRecord {
  location_id: number;
  name: string;
  zone_code: string;
  latitude: number;
  longitude: number;
  lost_count: number;
  found_count: number;
  resolved_count: number;
  total_count: number;
}

export interface CategoryStatRecord {
  category_code: string;
  label: string;
  lost_count: number;
  found_count: number;
  resolved_count: number;
  total_count: number;
  share_percent: number;
}

export interface CampusStatsRecord {
  campus_name: string;
  total_active_lost: number;
  total_active_found: number;
  total_resolved: number;
  total_matches: number;
  resolution_rate_percent?: number;
  avg_resolution_hours?: number | null;
  hotspots: LocationHotspotRecord[];
  top_categories?: CategoryStatRecord[];
}

export type ReportReason =
  | 'SPAM_FAKE'
  | 'INAPPROPRIATE'
  | 'ABUSE_HARASSMENT'
  | 'WRONG_INFO'
  | 'OTHER';

export interface ReportCreatePayload {
  target_type: 'ITEM' | 'CLAIM' | 'MESSAGE';
  target_id: string;
  reason: ReportReason;
  details?: string | null;
}
