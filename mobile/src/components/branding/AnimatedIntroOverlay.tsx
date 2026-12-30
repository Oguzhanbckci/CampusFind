import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { KASTAMONU_UNI_LOGO } from '@/constants/ui-theme';

const USE_NATIVE_DRIVER = Platform.OS !== 'web';

export function AnimatedIntroOverlay() {
  const [visible, setVisible] = useState(true);
  const dismissedRef = useRef(false);

  const containerOpacity = useRef(new Animated.Value(1)).current;
  const containerScale = useRef(new Animated.Value(1)).current;
  const logoScale = useRef(new Animated.Value(0.62)).current;
  const logoOpacity = useRef(new Animated.Value(0)).current;
  const textTranslateY = useRef(new Animated.Value(22)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const pillsOpacity = useRef(new Animated.Value(0)).current;
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const progress = useRef(new Animated.Value(0)).current;

  function dismissIntro() {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    Animated.parallel([
      Animated.timing(containerOpacity, {
        toValue: 0,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
      Animated.timing(containerScale, {
        toValue: 1.05,
        duration: 360,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start(() => {
      setVisible(false);
    });
  }

  useEffect(() => {
    const pulse1 = Animated.loop(
      Animated.sequence([
        Animated.timing(ring1, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(ring1, {
          toValue: 0,
          duration: 0,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    const pulse2 = Animated.loop(
      Animated.sequence([
        Animated.delay(550),
        Animated.timing(ring2, {
          toValue: 1,
          duration: 1800,
          easing: Easing.out(Easing.quad),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(ring2, {
          toValue: 0,
          duration: 0,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ])
    );

    pulse1.start();
    pulse2.start();

    Animated.sequence([
      Animated.parallel([
        Animated.spring(logoScale, {
          toValue: 1,
          friction: 6,
          tension: 68,
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.parallel([
        Animated.timing(textOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
        Animated.timing(textTranslateY, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: USE_NATIVE_DRIVER,
        }),
      ]),
      Animated.timing(pillsOpacity, {
        toValue: 1,
        duration: 320,
        useNativeDriver: USE_NATIVE_DRIVER,
      }),
    ]).start();

    Animated.timing(progress, {
      toValue: 1,
      duration: 2300,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start();

    const timer = setTimeout(() => {
      dismissIntro();
    }, 2400);

    return () => {
      clearTimeout(timer);
      pulse1.stop();
      pulse2.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!visible) return null;

  const ring1Scale = ring1.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.65] });
  const ring1Opacity = ring1.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.45, 0.16, 0] });
  const ring2Scale = ring2.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1.9] });
  const ring2Opacity = ring2.interpolate({ inputRange: [0, 0.7, 1], outputRange: [0.35, 0.12, 0] });
  const barScaleX = progress.interpolate({ inputRange: [0, 1], outputRange: [0.05, 1] });

  return (
    <Animated.View
      style={[
        styles.overlay,
        {
          opacity: containerOpacity,
          transform: [{ scale: containerScale }],
        },
      ]}>
      <Pressable style={styles.pressCatcher} onPress={dismissIntro}>
        {/* Arka plan dekoratif isik halkalari */}
        <View style={styles.glowTopRight} />
        <View style={styles.glowBottomLeft} />

        <View style={styles.centerContent}>
          <View style={styles.logoStage}>
            <Animated.View
              style={[
                styles.radarRing,
                {
                  opacity: ring1Opacity,
                  transform: [{ scale: ring1Scale }],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.radarRingSecondary,
                {
                  opacity: ring2Opacity,
                  transform: [{ scale: ring2Scale }],
                },
              ]}
            />
            <Animated.View
              style={[
                styles.logoMedallion,
                {
                  opacity: logoOpacity,
                  transform: [{ scale: logoScale }],
                },
              ]}>
              <Image
                source={KASTAMONU_UNI_LOGO}
                style={styles.logoImage}
                contentFit="contain"
              />
            </Animated.View>
          </View>

          <Animated.View
            style={[
              styles.textBlock,
              {
                opacity: textOpacity,
                transform: [{ translateY: textTranslateY }],
              },
            ]}>
            <View style={styles.uniPill}>
              <View style={styles.liveDot} />
              <Text style={styles.uniPillText}>KASTAMONU ÜNİVERSİTESİ · KUZEYKENT</Text>
            </View>

            <Text style={styles.brandTitle}>CampusFind</Text>
            <Text style={styles.projectSubtitle}>
              Yerleşke İçi Akıllı Kayıp Eşya Eşleştirme,{'\n'}Konum Doğrulama ve Güvenli Teslim Sistemi
            </Text>
          </Animated.View>

          <Animated.View style={[styles.featureRow, { opacity: pillsOpacity }]}>
            <View style={styles.featureChip}>
              <Ionicons name="sparkles" size={13} color="#60A5FA" />
              <Text style={styles.featureText}>Akıllı Eşleşme</Text>
            </View>
            <View style={styles.featureChip}>
              <Ionicons name="location" size={13} color="#F87171" />
              <Text style={styles.featureText}>Kuzeykent Harita</Text>
            </View>
            <View style={styles.featureChip}>
              <Ionicons name="qr-code" size={13} color="#34D399" />
              <Text style={styles.featureText}>QR Teslim</Text>
            </View>
          </Animated.View>
        </View>

        <View style={styles.footer}>
          <View style={styles.progressTrack}>
            <Animated.View
              style={[
                styles.progressFill,
                {
                  transform: [{ scaleX: barScaleX }],
                },
              ]}
            />
          </View>
          <Text style={styles.footerCaption}>Mühendislik ve Mimarlık Fakültesi · 2026</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 2000,
    backgroundColor: '#070C1A',
  },
  pressCatcher: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 28,
    paddingTop: 90,
    paddingBottom: 46,
    overflow: 'hidden',
  },
  glowTopRight: {
    position: 'absolute',
    top: -110,
    right: -90,
    width: 300,
    height: 300,
    borderRadius: 150,
    backgroundColor: 'rgba(220, 38, 38, 0.16)',
  },
  glowBottomLeft: {
    position: 'absolute',
    bottom: -120,
    left: -100,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(37, 99, 235, 0.18)',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 24,
  },
  logoStage: {
    width: 156,
    height: 156,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radarRing: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 2,
    borderColor: '#EF4444',
  },
  radarRingSecondary: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    borderWidth: 1.5,
    borderColor: '#3B82F6',
  },
  logoMedallion: {
    width: 124,
    height: 124,
    borderRadius: 62,
    backgroundColor: '#FFFFFF',
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    shadowColor: '#EF4444',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.35,
    shadowRadius: 22,
    elevation: 10,
  },
  logoImage: {
    width: '100%',
    height: '100%',
  },
  textBlock: {
    alignItems: 'center',
    gap: 10,
  },
  uniPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 999,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  uniPillText: {
    color: '#E2E8F0',
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  brandTitle: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  projectSubtitle: {
    color: '#94A3B8',
    fontSize: 13.5,
    lineHeight: 20,
    fontWeight: '500',
    textAlign: 'center',
    maxWidth: 315,
  },
  featureRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  featureChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.2)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  featureText: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '700',
  },
  footer: {
    width: '100%',
    alignItems: 'center',
    gap: 10,
  },
  progressTrack: {
    width: 170,
    height: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(148, 163, 184, 0.18)',
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    borderRadius: 999,
    backgroundColor: '#3B82F6',
  },
  footerCaption: {
    color: '#64748B',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
});
