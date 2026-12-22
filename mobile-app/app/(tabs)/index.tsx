// @ts-nocheck
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  StatusBar,
  Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter, useFocusEffect } from 'expo-router';
import { useAuth } from '../../context/AuthContext';
import evaluationService from '../../services/evaluationService';
import { IconSymbol } from '@/components/ui/icon-symbol';

const C = {
  primary: '#000066',
  primaryLight: '#EEF2FF',
  bg: '#F8FAFC',
  card: '#FFFFFF',
  text: '#0F172A',
  sub: '#64748B',
  border: '#E2E8F0',
  success: '#16A34A',
  successBg: '#DCFCE7',
  warn: '#B45309',
  warnBg: '#FEF3C7',
  purple: '#6D28D9',
  purpleBg: '#EDE9FE',
  blue: '#0369A1',
  blueBg: '#E0F2FE',
};

export default function StudentLecturesHome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, token, logout } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(260);

  const loadSessions = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const list = await evaluationService.getStudentActiveSessions(token);
      setSessions(list);
    } catch (err) {
      console.warn('Could not load student sessions:', err.message);
      setSessions([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      loadSessions();
    }, [loadSessions])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadSessions();
    setRefreshing(false);
  };

  const greeting = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  };

  const displayName = user?.full_name || user?.name || 'HTU Student';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const confirmedCount = sessions.filter((s) => s.myAttendance?.initial_status === 'confirmed').length;

  const handleLogout = () => {
    Alert.alert('Logout', 'Are you sure you want to logout?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Logout',
        style: 'destructive',
        onPress: async () => {
          await logout();
          router.replace('/login');
        },
      },
    ]);
  };

  const topPad = Math.max(insets.top + 32, 84);

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={C.primary} />

      {/* Full-height ScrollView underneath the pinned header so content never hits a hard clip edge */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.body, { paddingTop: headerHeight + 10 }]}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.contentWrap}>
        {/* Active / Scheduled Enrolled Lectures */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Today&apos;s Lectures</Text>
          <View style={styles.sectionRight}>
            <TouchableOpacity onPress={onRefresh} style={styles.refreshChip} activeOpacity={0.7} disabled={refreshing}>
              {refreshing ? (
                <ActivityIndicator size="small" color={C.primary} />
              ) : (
                <IconSymbol name="refresh" size={14} color={C.primary} />
              )}
            </TouchableOpacity>
            <Text style={styles.sectionCount}>{sessions.length}</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={C.primary} />
            <Text style={styles.muted}>Loading enrolled lectures...</Text>
          </View>
        ) : sessions.length === 0 ? (
          <View style={styles.emptyCard}>
            <IconSymbol name="calendar" size={34} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No Active Lectures Right Now</Text>
            <Text style={styles.emptySub}>
              When your lecturer starts an in-person or online session, it will appear here. You can also scan a QR code or paste an online link directly.
            </Text>
          </View>
        ) : (
          sessions.map((s) => {
            const isOnline = s.delivery_mode === 'online';
            const att = s.myAttendance;
            const openRound = (s.rounds || []).find((r) => r.status === 'open');
            return (
              <View key={s.session_id} style={styles.sessionCard}>
                <View style={styles.badgeRow}>
                  <View style={[styles.badge, { backgroundColor: isOnline ? C.purpleBg : C.blueBg }]}>
                    <IconSymbol name={isOnline ? 'video' : 'mappin'} size={11} color={isOnline ? C.purple : C.blue} />
                    <Text style={[styles.badgeText, { color: isOnline ? C.purple : C.blue }]}>
                      {isOnline ? `Online (${s.meeting_platform || 'Link'})` : `${s.venue?.code || 'Campus Venue'}`}
                    </Text>
                  </View>

                  {att ? (
                    <View
                      style={[
                        styles.badge,
                        { backgroundColor: att.initial_status === 'confirmed' ? C.successBg : C.warnBg },
                      ]}
                    >
                      <IconSymbol
                        name={att.initial_status === 'confirmed' ? 'checkmark.circle.fill' : 'clock.fill'}
                        size={11}
                        color={att.initial_status === 'confirmed' ? C.success : C.warn}
                      />
                      <Text
                        style={[
                          styles.badgeText,
                          { color: att.initial_status === 'confirmed' ? C.success : C.warn },
                        ]}
                      >
                        {att.initial_status === 'confirmed' ? 'Attendance Confirmed' : 'Pending Confirmation'}
                      </Text>
                    </View>
                  ) : (
                    <View style={[styles.badge, { backgroundColor: '#F1F5F9' }]}>
                      <Text style={[styles.badgeText, { color: '#475569' }]}>Not Checked In</Text>
                    </View>
                  )}
                </View>

                <Text style={styles.courseCode}>{s.course?.code} • {s.course?.stream} Stream</Text>
                <Text style={styles.sessionTitle}>{s.title}</Text>
                <Text style={styles.lecturerLine}>Lecturer: {s.lecturer_name}</Text>

                <TouchableOpacity
                  style={styles.cardActionBtn}
                  onPress={() =>
                    router.push({
                      pathname: '/(tabs)/check-in',
                      params: { sessionId: s.session_id },
                    })
                  }
                >
                  <IconSymbol name={att?.initial_status === 'confirmed' && openRound ? 'arrow.right.circle.fill' : 'qrcode'} size={15} color="#FFFFFF" />
                  <Text style={styles.cardActionText}>
                    {att?.initial_status === 'confirmed' && openRound
                      ? openRound.round_type === 'pulse'
                        ? 'Give Quick Lecture Pulse'
                        : 'Evaluate This Lecture'
                      : att
                      ? 'View Check-In Status'
                      : 'Check In'}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          })
        )}

        {/* Subtle privacy footer */}
        <View style={styles.privacyFooter}>
          <IconSymbol name="lock.fill" size={13} color={C.sub} />
          <Text style={styles.privacyFooterText}>
            Lecture feedback is anonymous and never linked to your account.
          </Text>
        </View>
        </View>
      </ScrollView>

      {/* Pinned Top Block floating smoothly over the ScrollView with soft fade mist */}
      <View
        style={styles.fixedHeaderWrap}
        pointerEvents="box-none"
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 0 && Math.abs(h - headerHeight) > 1) setHeaderHeight(h);
        }}
      >
        <LinearGradient
          colors={['rgba(248, 250, 252, 0.98)', 'rgba(248, 250, 252, 0.85)', 'rgba(248, 250, 252, 0)']}
          locations={[0, 0.52, 1]}
          pointerEvents="none"
          style={styles.headerFade}
        />

        <View style={[styles.hero, { paddingTop: topPad, minHeight: topPad + 100 }]}>
          {/* Top Row: Avatar + Student Identity on Left, Quick Actions on Right */}
          <View style={styles.heroTopRow}>
            <TouchableOpacity style={styles.avatarWrap} onPress={() => router.push('/(tabs)/profile')} activeOpacity={0.8}>
              <View style={styles.avatar}>
                <Text style={styles.avatarInitials}>{initials}</Text>
              </View>
              <View style={styles.avatarOnline} />
            </TouchableOpacity>

            <View style={styles.identityCol}>
              <Text style={styles.heroGreeting}>{greeting()}</Text>
              <Text style={styles.heroName} numberOfLines={1}>{displayName}</Text>
              <Text style={styles.heroMeta} numberOfLines={1}>
                {user?.index_or_staff_id || user?.studentId || user?.email || 'Ho Technical University'}
              </Text>
            </View>

            <View style={styles.heroActions}>
              <TouchableOpacity
                style={styles.heroIconBtn}
                onPress={() => router.push('/(tabs)/check-in')}
                activeOpacity={0.75}
              >
                <IconSymbol name="qrcode" size={18} color="#FFFFFF" />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.heroLogoutBtn}
                onPress={handleLogout}
                activeOpacity={0.75}
              >
                <IconSymbol name="logout" size={18} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Clean single-line academic metadata */}
          <Text style={styles.heroSubline} numberOfLines={1}>
            {user?.department || 'Computer Science'}  ·  {user?.classGroup || user?.class_group || 'BTech CS 400 Regular'}
          </Text>
        </View>

        {/* Straddling White Bar — half up on navy header, half down below */}
        <View style={styles.floatingCard}>
          <View style={styles.quickStatsRow}>
            <View style={styles.quickStat}>
              <Text style={[styles.quickStatVal, { color: C.primary }]}>{sessions.length}</Text>
              <Text style={styles.quickStatLbl}>Active</Text>
            </View>
            <View style={styles.quickStatDivider} />
            <View style={styles.quickStat}>
              <Text style={[styles.quickStatVal, { color: C.success }]}>{confirmedCount}</Text>
              <Text style={styles.quickStatLbl}>Confirmed</Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.scanPillBtn}
            onPress={() => router.push('/(tabs)/check-in')}
          >
            <IconSymbol name="qrcode" size={18} color="#FFFFFF" />
            <Text style={styles.scanPillText}>Scan QR / Link</Text>
          </TouchableOpacity>
        </View>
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
    bottom: -28,
    height: 92,
    zIndex: 5,
  },
  scroll: { flex: 1, backgroundColor: C.bg },
  body: { flexGrow: 1, paddingBottom: 110 },
  hero: {
    backgroundColor: C.primary,
    paddingHorizontal: 20,
    paddingBottom: 42,
    overflow: 'hidden',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    zIndex: 10,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarWrap: { position: 'relative' },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255,255,255,0.22)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  avatarInitials: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  avatarOnline: {
    position: 'absolute',
    bottom: 1,
    right: 1,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  identityCol: { flex: 1 },
  heroGreeting: { fontSize: 12, color: 'rgba(255,255,255,0.75)', fontWeight: '600' },
  heroName: { fontSize: 19, fontWeight: '800', color: '#FFFFFF', marginTop: 1 },
  heroMeta: { fontSize: 11, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  heroActions: { flexDirection: 'row', gap: 8 },
  heroIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroLogoutBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(239, 68, 68, 0.25)',
    borderWidth: 1,
    borderColor: 'rgba(254, 202, 202, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSubline: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.78)',
    marginTop: 10,
    lineHeight: 17,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  heroBadgeText: { fontSize: 11, color: '#FFFFFF', fontWeight: '600' },
  contentWrap: { flex: 1, paddingHorizontal: 16, paddingTop: 4, backgroundColor: C.bg },
  floatingCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 13,
    paddingHorizontal: 16,
    marginHorizontal: 16,
    marginTop: -28,
    marginBottom: 0,
    zIndex: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  quickStatsRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  quickStat: { alignItems: 'center', minWidth: 46 },
  quickStatVal: { fontSize: 20, fontWeight: '800' },
  quickStatLbl: { fontSize: 10, color: C.sub, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.5, marginTop: 1 },
  quickStatDivider: { width: 1, height: 28, backgroundColor: '#E2E8F0' },
  scanPillBtn: {
    backgroundColor: C.primary,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  scanPillText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 },
  sectionRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  refreshChip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: C.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: C.text },
  sectionCount: {
    backgroundColor: C.primaryLight,
    color: C.primary,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 9,
    paddingVertical: 2,
    borderRadius: 999,
  },
  centerBox: { paddingVertical: 36, alignItems: 'center', gap: 10 },
  muted: { color: C.sub, fontSize: 13 },
  emptyCard: {
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 26,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: C.text },
  emptySub: { fontSize: 12, color: C.sub, textAlign: 'center', lineHeight: 18 },
  sessionCard: {
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    marginBottom: 12,
  },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: { fontSize: 11, fontWeight: '700' },
  courseCode: { fontSize: 12, fontWeight: '700', color: C.primary },
  sessionTitle: { fontSize: 16, fontWeight: '700', color: C.text, marginTop: 2 },
  lecturerLine: { fontSize: 12, color: C.sub, marginTop: 4, marginBottom: 12 },
  cardActionBtn: {
    backgroundColor: C.primary,
    borderRadius: 10,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  cardActionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  privacyFooter: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 6,
    flexDirection: 'row',
    gap: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  privacyFooterText: { fontSize: 12, color: C.sub },
});
