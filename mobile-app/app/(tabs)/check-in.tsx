// @ts-nocheck
import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
  AppState,
} from 'react-native';
import { useLocalSearchParams, useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import * as Haptics from 'expo-haptics';
import { IconSymbol } from '@/components/ui/icon-symbol';
import PageHeroHeader from '@/components/PageHeroHeader';
import evaluationService from '../../services/evaluationService';
import { useAuth } from '../../context/AuthContext';

const C = {
  primary: '#000066',
  primaryLight: '#EEF2FF',
  bg: '#F8FAFC',
  card: '#FFFFFF',
  text: '#0F172A',
  sub: '#64748B',
  border: '#E2E8F0',
  success: '#16A34A',
  successBg: '#ECFDF5',
  warn: '#B45309',
  warnBg: '#FFFBEB',
  error: '#DC2626',
  errorBg: '#FEF2F2',
  purple: '#6D28D9',
};

const PULSE_OPTIONS = [
  { key: 'proceed', label: 'Move On — Clear', color: '#16A34A', bg: '#F0FDF4' },
  { key: 'clarify', label: 'Stay Here — Need Clarification', color: '#D97706', bg: '#FFFBEB' },
  { key: 'too_fast', label: 'Pace Too Fast — Slow Down', color: '#EA580C', bg: '#FFF7ED' },
  { key: 'audio_visual', label: 'Audio / Visual Issue', color: '#DC2626', bg: '#FEF2F2' },
];

const RATING_FIELDS = [
  { key: 'clarity', title: 'Lecture Clarity', sub: 'How clear were the explanations?' },
  { key: 'engagement', title: 'Engagement', sub: 'How interactive was the lecture?' },
  { key: 'pace', title: 'Teaching Pace', sub: 'Was the speed comfortable to follow?' },
  { key: 'overall', title: 'Overall Quality', sub: 'Overall session rating' },
];

function extractDynamicToken(raw = '') {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (s.includes('/evaluate/')) {
    return decodeURIComponent(s.split('/evaluate/').pop().split('?')[0].split('#')[0].trim());
  }
  return s;
}

export default function VerifiedCheckInScreen() {
  const params = useLocalSearchParams();
  const { user, token: jwtToken } = useAuth();

  const [permission, requestPermission] = useCameraPermissions();
  const [isFocused, setIsFocused] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [inputMode, setInputMode] = useState('scan'); // 'scan' | 'manual'
  const [scanned, setScanned] = useState(false);
  const [rawInput, setRawInput] = useState(typeof params.token === 'string' ? params.token : '');

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      setAppActive(nextState === 'active');
    });
    return () => sub.remove();
  }, []);

  // Track tab/screen focus using expo-router's own NavigationContext so CameraView re-binds cleanly
  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      setScanned(false);
      return () => {
        setIsFocused(false);
        setCameraReady(false);
        setTorchOn(false);
      };
    }, [])
  );

  // Resolved lecture session from dynamic QR/link or direct sessionId
  const [dynamicToken, setDynamicToken] = useState('');
  const [resolvedSession, setResolvedSession] = useState(null);
  const [loadingToken, setLoadingToken] = useState(false);

  // Step 2: Check-In & Presence Corroboration
  const [presenceChoice, setPresenceChoice] = useState('present');
  const [checkingIn, setCheckingIn] = useState(false);
  const [attendance, setAttendance] = useState(null);
  const [proximityInfo, setProximityInfo] = useState(null);
  const [openRound, setOpenRound] = useState(null);

  // Step 3 & 4: Volatile Single-Use Anonymous Credential (NEVER saved to AsyncStorage/SecureStore!)
  const [anonCred, setAnonCred] = useState(null);
  const [claiming, setClaiming] = useState(false);
  const [pulseChoice, setPulseChoice] = useState('');
  const [ratings, setRatings] = useState({ clarity: 0, engagement: 0, pace: 0, overall: 0 });
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedResult, setSubmittedResult] = useState(null);
  const [headerHeight, setHeaderHeight] = useState(255);

  const pollMyStatus = useCallback(
    async (sid) => {
      if (!jwtToken || !sid) return;
      try {
        const st = await evaluationService.getMySessionStatus(jwtToken, sid);
        if (st?.attendance) setAttendance(st.attendance);
        setOpenRound(st?.openRound || null);
      } catch {
        // ignore poll errors
      }
    },
    [jwtToken]
  );

  // If navigated directly from Home with an already-checked-in sessionId
  useEffect(() => {
    let cancelled = false;
    if (typeof params.sessionId === 'string' && params.sessionId && jwtToken) {
      const sid = params.sessionId;
      (async () => {
        try {
          const st = await evaluationService.getMySessionStatus(jwtToken, sid);
          if (!cancelled) {
            if (st?.attendance) setAttendance(st.attendance);
            setOpenRound(st?.openRound || null);
            setResolvedSession({ session_id: sid, title: 'Active Lecture Session', delivery_mode: 'in_person' });
          }
        } catch {
          // ignore
        }
      })();
    }
    return () => {
      cancelled = true;
    };
  }, [params.sessionId, jwtToken]);

  // Poll confirmation status every 4s while waiting
  useEffect(() => {
    const sid = resolvedSession?.session_id;
    if (!sid || !attendance || anonCred || submittedResult) return;
    const id = setInterval(() => pollMyStatus(sid), 4000);
    return () => clearInterval(id);
  }, [resolvedSession?.session_id, attendance, anonCred, submittedResult, pollMyStatus]);

  const handleResolveToken = async (rawVal) => {
    const clean = extractDynamicToken(rawVal ?? rawInput);
    if (!clean) {
      Alert.alert('Missing Code', 'Please scan the lecture QR code or paste the 60-second signed online link.');
      setScanned(false);
      return;
    }
    try {
      setLoadingToken(true);
      const data = await evaluationService.resolveDynamicToken(clean);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDynamicToken(clean);
      setResolvedSession(data.session);
      if (data.round) setOpenRound(data.round);
      await pollMyStatus(data.session.session_id);
    } catch (err) {
      Alert.alert('Invalid or Expired Code', err.message);
      setScanned(false);
    } finally {
      setLoadingToken(false);
    }
  };

  const handleBarCodeScanned = ({ data }) => {
    if (scanned) return;
    setScanned(true);
    setRawInput(data);
    handleResolveToken(data);
  };

  const captureFreshLocation = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return null;
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      return {
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
        accuracy: pos.coords.accuracy,
        timestamp: pos.timestamp,
      };
    } catch {
      return null;
    }
  };

  const handleCheckIn = async () => {
    if (!jwtToken) {
      Alert.alert('Sign In Required', 'Please log in with your student account first.');
      return;
    }
    try {
      setCheckingIn(true);
      const isOnline = resolvedSession?.delivery_mode === 'online';
      const location = isOnline ? null : await captureFreshLocation();
      const res = await evaluationService.checkInAttendance(jwtToken, {
        token: dynamicToken,
        location,
        presence_report: presenceChoice,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setAttendance(res.data.attendance);
      setProximityInfo(res.data.proximity);
      await pollMyStatus(resolvedSession.session_id);
    } catch (err) {
      Alert.alert('Check-In Blocked', err.message);
    } finally {
      setCheckingIn(false);
    }
  };

  const handleClaimCredential = async () => {
    try {
      setClaiming(true);
      const cred = await evaluationService.issueAnonymousCredential(jwtToken, {
        sessionId: resolvedSession.session_id,
        roundId: openRound?.round_id,
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setAnonCred(cred);
    } catch (err) {
      Alert.alert('Cannot Claim Credential', err.message);
    } finally {
      setClaiming(false);
    }
  };

  const handleRedeem = async () => {
    if (anonCred.roundType === 'pulse' && !pulseChoice) {
      Alert.alert('Select Response', 'Please tap one of the pulse choices.');
      return;
    }
    if (anonCred.roundType === 'final' && Object.values(ratings).some((v) => v < 1)) {
      Alert.alert('Incomplete Ratings', 'Please rate all four dimensions (1–5).');
      return;
    }
    try {
      setSubmitting(true);
      const payload =
        anonCred.roundType === 'pulse'
          ? { anonymousToken: anonCred.anonymousToken, pulseChoice, comment }
          : { anonymousToken: anonCred.anonymousToken, ...ratings, comment };

      const res = await evaluationService.redeemAnonymousEvaluation(payload);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setSubmittedResult(res.data);
      // Immediately clear single-use credential from volatile memory
      setAnonCred(null);
    } catch (err) {
      Alert.alert('Submission Failed', err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const resetAll = () => {
    setScanned(false);
    setRawInput('');
    setDynamicToken('');
    setResolvedSession(null);
    setAttendance(null);
    setProximityInfo(null);
    setAnonCred(null);
    setSubmittedResult(null);
    setPulseChoice('');
    setRatings({ clarity: 0, engagement: 0, pace: 0, overall: 0 });
    setComment('');
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={C.primary} />
      <KeyboardAvoidingView style={styles.scroll} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[styles.body, { paddingTop: headerHeight + 14 }]}
          contentInsetAdjustmentBehavior="never"
          automaticallyAdjustContentInsets={false}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.contentWrap}>
          {/* ─── COMPLETED ─── */}
          {submittedResult ? (
            <View style={styles.card}>
              <View style={{ alignItems: 'center', paddingVertical: 14 }}>
                <IconSymbol name="checkmark.circle.fill" size={52} color={C.success} />
                <Text style={[styles.h2, { marginTop: 10 }]}>Feedback Submitted</Text>
                <Text style={[styles.muted, { textAlign: 'center', marginTop: 6 }]}>
                  Thank you. Your response has been recorded anonymously.
                </Text>
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 18, width: '100%' }]} onPress={resetAll}>
                  <Text style={styles.primaryBtnText}>Done</Text>
                </TouchableOpacity>
              </View>
            </View>
          ) : anonCred ? (
            /* ─── STEP 4: STRICTLY ANONYMOUS REDEMPTION ─── */
            <View style={styles.card}>
              <View style={styles.anonBanner}>
                <IconSymbol name="lock.fill" size={15} color="#065F46" />
                <Text style={styles.anonBannerText}>
                  Your response is anonymous and is not linked to your student account.
                </Text>
              </View>

              <Text style={styles.h2}>{anonCred.roundPrompt}</Text>

              {anonCred.roundType === 'pulse' ? (
                <View style={{ gap: 10, marginTop: 12 }}>
                  {PULSE_OPTIONS.map((opt) => {
                    const active = pulseChoice === opt.key;
                    return (
                      <TouchableOpacity
                        key={opt.key}
                        onPress={() => setPulseChoice(opt.key)}
                        style={[
                          styles.pulseBtn,
                          {
                            borderColor: active ? opt.color : C.border,
                            backgroundColor: active ? opt.bg : '#FFFFFF',
                            borderWidth: active ? 2 : 1,
                          },
                        ]}
                      >
                        <Text style={[styles.pulseBtnText, { color: active ? opt.color : C.text }]}>{opt.label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : (
                <View style={{ gap: 14, marginTop: 12 }}>
                  {RATING_FIELDS.map((f) => (
                    <View key={f.key}>
                      <Text style={styles.fieldTitle}>{f.title}</Text>
                      <Text style={styles.fieldSub}>{f.sub}</Text>
                      <View style={styles.ratingRow}>
                        {[1, 2, 3, 4, 5].map((n) => {
                          const active = ratings[f.key] === n;
                          return (
                            <TouchableOpacity
                              key={n}
                              onPress={() => setRatings((prev) => ({ ...prev, [f.key]: n }))}
                              style={[styles.ratingBox, active && styles.ratingBoxActive]}
                            >
                              <Text style={[styles.ratingBoxText, active && { color: '#FFFFFF' }]}>{n}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    </View>
                  ))}
                </View>
              )}

              <Text style={[styles.fieldTitle, { marginTop: 16 }]}>Additional Comment (Optional)</Text>
              <TextInput
                multiline
                numberOfLines={3}
                placeholder="Share feedback on clarity, pace, or examples..."
                value={comment}
                onChangeText={setComment}
                style={styles.textArea}
              />

              <TouchableOpacity
                disabled={submitting}
                style={[styles.primaryBtn, { marginTop: 14 }]}
                onPress={handleRedeem}
              >
                {submitting ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Submit Feedback</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : !resolvedSession ? (
            /* ─── STEP 1: SCAN DYNAMIC 30s QR OR PASTE 60s ONLINE LINK ─── */
            <View style={styles.card}>
              <View style={styles.segmentRow}>
                <TouchableOpacity
                  style={[styles.segmentBtn, inputMode === 'scan' && styles.segmentActive]}
                  onPress={() => {
                    setInputMode('scan');
                    setScanned(false);
                  }}
                >
                  <Text style={[styles.segmentText, inputMode === 'scan' && styles.segmentTextActive]}>Scan 30s QR</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.segmentBtn, inputMode === 'manual' && styles.segmentActive]}
                  onPress={() => setInputMode('manual')}
                >
                  <Text style={[styles.segmentText, inputMode === 'manual' && styles.segmentTextActive]}>Paste 60s Link</Text>
                </TouchableOpacity>
              </View>

              {inputMode === 'scan' ? (
                <View>
                  {!permission?.granted ? (
                    <View style={styles.permBox}>
                      <IconSymbol name="camera.fill" size={32} color={C.primary} />
                      <Text style={styles.h2}>Camera Permission Needed</Text>
                      <Text style={[styles.muted, { textAlign: 'center' }]}>
                        Allow camera access to scan your lecturer&apos;s rotating 30-second QR code.
                      </Text>
                      <TouchableOpacity style={styles.primaryBtn} onPress={requestPermission}>
                        <Text style={styles.primaryBtnText}>Enable Camera</Text>
                      </TouchableOpacity>
                    </View>
                  ) : (
                    <View style={styles.cameraWrap} collapsable={false}>
                      {isFocused && appActive ? (
                        <CameraView
                          key={`qr-cam-${isFocused ? 'on' : 'off'}`}
                          style={styles.cameraView}
                          facing="back"
                          active={isFocused && appActive}
                          enableTorch={torchOn}
                          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                          onCameraReady={() => {
                            setCameraReady(true);
                            setCameraError('');
                          }}
                          onMountError={(err) => {
                            setCameraError(err?.message || 'Unable to start camera preview on this device.');
                          }}
                          onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
                        />
                      ) : (
                        <View style={styles.cameraPlaceholder}>
                          <ActivityIndicator size="large" color="#FFFFFF" />
                        </View>
                      )}

                      {/* Overlay Reticle & Controls (sibling to CameraView, never a child) */}
                      <View pointerEvents="box-none" style={styles.cameraOverlay}>
                        {!cameraReady && !cameraError && (
                          <View style={styles.cameraStatusPill}>
                            <ActivityIndicator size="small" color="#FFFFFF" />
                            <Text style={styles.cameraStatusText}>Starting camera...</Text>
                          </View>
                        )}
                        {cameraError ? (
                          <View style={styles.cameraErrorBox}>
                            <Text style={styles.cameraStatusText}>{cameraError}</Text>
                          </View>
                        ) : (
                          <View style={styles.scanFrame}>
                            <View style={[styles.corner, styles.cornerTL]} />
                            <View style={[styles.corner, styles.cornerTR]} />
                            <View style={[styles.corner, styles.cornerBL]} />
                            <View style={[styles.corner, styles.cornerBR]} />
                          </View>
                        )}

                        <View style={styles.cameraControlsRow}>
                          <TouchableOpacity
                            style={styles.cameraCtrlBtn}
                            onPress={() => setTorchOn((v) => !v)}
                            activeOpacity={0.8}
                          >
                            <IconSymbol name={torchOn ? 'sun' : 'lightbulb.fill'} size={16} color="#FFFFFF" />
                            <Text style={styles.cameraCtrlText}>{torchOn ? 'Flash On' : 'Flash'}</Text>
                          </TouchableOpacity>
                          {scanned && (
                            <TouchableOpacity
                              style={styles.cameraCtrlBtn}
                              onPress={() => setScanned(false)}
                              activeOpacity={0.8}
                            >
                              <IconSymbol name="refresh" size={16} color="#FFFFFF" />
                              <Text style={styles.cameraCtrlText}>Scan Again</Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      </View>
                    </View>
                  )}
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <Text style={styles.fieldTitle}>Paste Online 60s Signed Link or Token</Text>
                  <TextInput
                    placeholder="https://.../evaluate/eyJ..."
                    value={rawInput}
                    onChangeText={setRawInput}
                    autoCapitalize="none"
                    style={styles.input}
                  />
                  <TouchableOpacity
                    disabled={loadingToken}
                    style={styles.primaryBtn}
                    onPress={() => handleResolveToken(rawInput)}
                  >
                    {loadingToken ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Verify Signed Credential</Text>
                    )}
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ) : !attendance ? (
            /* ─── STEP 2: GPS / ONLINE ATTENDANCE CHECK-IN + LECTURER PRESENCE ─── */
            <View style={styles.card}>
              <Text style={styles.courseLabel}>{resolvedSession.course?.code || 'Lecture Session'}</Text>
              <Text style={styles.h2}>{resolvedSession.title}</Text>
              <Text style={[styles.muted, { marginTop: 4, marginBottom: 14 }]}>
                {resolvedSession.delivery_mode === 'online'
                  ? 'Online Session: GPS is skipped. Your name will be verified against the meeting participant list.'
                  : 'In-Person Session: Requests a fresh GPS reading (lat, lng, accuracy u) for proximity review priority.'}
              </Text>

              <Text style={styles.fieldTitle}>Is the lecturer in class?</Text>
              <View style={styles.presenceRow}>
                {[
                  ['present', 'Present'],
                  ['late', 'Late'],
                  ['absent', 'Absent'],
                ].map(([val, lbl]) => (
                  <TouchableOpacity
                    key={val}
                    onPress={() => setPresenceChoice(val)}
                    style={[styles.presenceChip, presenceChoice === val && styles.presenceChipActive]}
                  >
                    <Text style={[styles.presenceText, presenceChoice === val && { color: C.primary }]}>{lbl}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                disabled={checkingIn}
                style={[styles.primaryBtn, { marginTop: 16 }]}
                onPress={handleCheckIn}
              >
                {checkingIn ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.primaryBtnText}>Confirm Check-In</Text>
                )}
              </TouchableOpacity>
            </View>
          ) : (
            /* ─── STEP 3: CONFIRMATION STATUS & CLAIM SINGLE-USE CREDENTIAL ─── */
            <View style={styles.card}>
              <View
                style={[
                  styles.statusBanner,
                  { backgroundColor: attendance.initial_status === 'confirmed' ? C.successBg : C.warnBg },
                ]}
              >
                <IconSymbol
                  name={attendance.initial_status === 'confirmed' ? 'checkmark.seal.fill' : 'clock.fill'}
                  size={20}
                  color={attendance.initial_status === 'confirmed' ? C.success : C.warn}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontWeight: '800',
                      fontSize: 14,
                      color: attendance.initial_status === 'confirmed' ? '#065F46' : '#92400E',
                    }}
                  >
                    {attendance.initial_status === 'confirmed'
                      ? 'Attendance Confirmed'
                      : 'Waiting for Lecturer Confirmation'}
                  </Text>
                  <Text style={{ fontSize: 12, color: '#475569', marginTop: 2 }}>
                    Location: {String(attendance.proximity_class || '').toUpperCase()} • End Check: {attendance.final_status}
                  </Text>
                  {proximityInfo?.note ? (
                    <Text style={{ fontSize: 11, color: '#64748B', marginTop: 2 }}>{proximityInfo.note}</Text>
                  ) : null}
                </View>
              </View>

              {openRound ? (
                <View style={styles.roundBox}>
                  <Text style={styles.roundType}>OPEN {openRound.round_type.toUpperCase()} ROUND</Text>
                  <Text style={styles.roundPrompt}>{openRound.prompt}</Text>
                  <TouchableOpacity
                    disabled={claiming || attendance.initial_status !== 'confirmed'}
                    style={[
                      styles.primaryBtn,
                      attendance.initial_status !== 'confirmed' && { backgroundColor: '#94A3B8' },
                    ]}
                    onPress={handleClaimCredential}
                  >
                    {claiming ? (
                      <ActivityIndicator color="#FFFFFF" />
                    ) : (
                      <Text style={styles.primaryBtnText}>Open Feedback Form</Text>
                    )}
                  </TouchableOpacity>
                </View>
              ) : (
                <Text style={[styles.muted, { textAlign: 'center', marginVertical: 14 }]}>
                  No feedback round is currently open. Status refreshes automatically every few seconds.
                </Text>
              )}

              <TouchableOpacity
                style={styles.secondaryBtn}
                onPress={() => pollMyStatus(resolvedSession.session_id)}
              >
                <IconSymbol name="refresh" size={14} color={C.primary} />
                <Text style={styles.secondaryBtnText}>Refresh Confirmation Status</Text>
              </TouchableOpacity>
            </View>
          )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <View
        style={styles.fixedHeaderWrap}
        pointerEvents="box-none"
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 0 && Math.abs(h - headerHeight) > 1) setHeaderHeight(h);
        }}
      >
        <LinearGradient
          colors={['rgba(248, 250, 252, 0.96)', 'rgba(248, 250, 252, 0)']}
          pointerEvents="none"
          style={styles.headerFade}
        />
        <PageHeroHeader
          title="Lecture Check-In"
          subtitle="Scan the lecture QR code or paste an online session link."
          icon="qrcode"
          showBack={false}
          rightAction={
            resolvedSession ? (
              <TouchableOpacity style={styles.heroActionBtn} onPress={resetAll}>
                <IconSymbol name="refresh" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            ) : null
          }
          badges={[
            { icon: 'building.columns', label: user?.department || 'Computer Science' },
            { icon: 'graduationcap.fill', label: `${user?.stream || 'Regular'} Stream` },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  fixedHeaderWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: 'transparent',
  },
  headerFade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: -24,
    height: 48,
    zIndex: 5,
  },
  scroll: { flex: 1, backgroundColor: C.bg },
  body: { flexGrow: 1, paddingBottom: 110 },
  contentWrap: { flex: 1, paddingHorizontal: 16, paddingTop: 0, backgroundColor: C.bg },
  heroActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: {
    backgroundColor: C.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: C.border,
    padding: 18,
    shadowColor: C.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 6,
  },
  segmentRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  segmentBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  segmentActive: { backgroundColor: C.primary, borderColor: C.primary },
  segmentText: { fontSize: 13, fontWeight: '700', color: C.sub },
  segmentTextActive: { color: '#FFFFFF' },
  permBox: { padding: 24, alignItems: 'center', gap: 10 },
  cameraWrap: {
    width: '100%',
    height: 320,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  cameraView: {
    width: '100%',
    height: 320,
  },
  cameraPlaceholder: {
    width: '100%',
    height: 320,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0F172A',
  },
  cameraOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  cameraStatusPill: {
    position: 'absolute',
    top: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  cameraErrorBox: {
    backgroundColor: 'rgba(220, 38, 38, 0.88)',
    padding: 12,
    borderRadius: 10,
  },
  cameraStatusText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  scanFrame: {
    width: 210,
    height: 210,
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
    borderColor: '#FFFFFF',
  },
  cornerTL: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 12 },
  cornerTR: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 12 },
  cornerBL: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 12 },
  cornerBR: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 12 },
  cameraControlsRow: {
    position: 'absolute',
    bottom: 12,
    flexDirection: 'row',
    gap: 10,
  },
  cameraCtrlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 102, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  cameraCtrlText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  h2: { fontSize: 17, fontWeight: '800', color: C.text },
  muted: { fontSize: 13, color: C.sub, lineHeight: 18 },
  courseLabel: { fontSize: 12, fontWeight: '700', color: C.primary, marginBottom: 2 },
  fieldTitle: { fontSize: 13, fontWeight: '700', color: C.text, marginBottom: 4 },
  fieldSub: { fontSize: 11, color: C.sub, marginBottom: 6 },
  input: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: C.text,
    backgroundColor: '#FFFFFF',
  },
  textArea: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: C.text,
    minHeight: 80,
    textAlignVertical: 'top',
  },
  presenceRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  presenceChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
  },
  presenceChipActive: { borderColor: C.primary, borderWidth: 2, backgroundColor: C.primaryLight },
  presenceText: { fontSize: 12, fontWeight: '700', color: C.sub },
  primaryBtn: {
    backgroundColor: C.primary,
    borderRadius: 11,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  secondaryBtn: {
    marginTop: 10,
    backgroundColor: C.primaryLight,
    borderRadius: 10,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: { color: C.primary, fontSize: 13, fontWeight: '700' },
  statusBanner: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    marginBottom: 14,
    alignItems: 'flex-start',
  },
  roundBox: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    padding: 14,
  },
  roundType: { fontSize: 11, fontWeight: '800', color: C.purple, marginBottom: 4 },
  roundPrompt: { fontSize: 14, fontWeight: '600', color: C.text, marginBottom: 12 },
  anonBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: C.successBg,
    borderRadius: 10,
    padding: 10,
    marginBottom: 14,
  },
  anonBannerText: { flex: 1, fontSize: 12, fontWeight: '600', color: '#065F46' },
  pulseBtn: { paddingVertical: 13, paddingHorizontal: 14, borderRadius: 10 },
  pulseBtnText: { fontSize: 14, fontWeight: '700' },
  ratingRow: { flexDirection: 'row', gap: 8 },
  ratingBox: {
    flex: 1,
    height: 40,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: C.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  ratingBoxActive: { backgroundColor: C.primary, borderColor: C.primary },
  ratingBoxText: { fontSize: 15, fontWeight: '700', color: C.text },
  resultPill: {
    marginTop: 14,
    backgroundColor: C.primaryLight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  resultPillText: { fontSize: 12, fontWeight: '700', color: C.primary },
});
