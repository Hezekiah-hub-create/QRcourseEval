// @ts-nocheck
import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  TouchableOpacity,
  StatusBar,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { useAuth } from '../../context/AuthContext';
import evaluationService from '../../services/evaluationService';
import { IconSymbol } from '@/components/ui/icon-symbol';
import PageHeroHeader from '@/components/PageHeroHeader';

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
};

export default function AttendanceHistoryScreen() {
  const { token } = useAuth();
  const [records, setRecords] = useState([]);
  const [summaryCourses, setSummaryCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(255);

  const load = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const [list, summaryData] = await Promise.all([
        evaluationService.getMyAttendance(token),
        evaluationService.getMyAttendanceSummary(token).catch(() => ({ courses: [] })),
      ]);
      setRecords(list);
      setSummaryCourses(summaryData?.courses || []);
    } catch {
      setRecords([]);
      setSummaryCourses([]);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor={C.primary} />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[styles.body, { paddingTop: headerHeight + 4 }]}
        contentInsetAdjustmentBehavior="never"
        automaticallyAdjustContentInsets={false}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.contentWrap}>
          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={C.primary} />
            </View>
          ) : (
            <>
              {summaryCourses.length > 0 && (
                <View style={styles.summarySection}>
                  <Text style={styles.sectionHeading}>Semester Attendance Standing</Text>
                  {summaryCourses.map((course) => {
                    const isLimit = course.standing === 'threshold_reached';
                    const isWarn = course.standing === 'at_risk';
                    const badgeBg = isLimit ? '#FEE2E2' : isWarn ? C.warnBg : C.successBg;
                    const badgeColor = isLimit ? '#B91C1C' : isWarn ? C.warn : C.success;
                    return (
                      <View key={course.course_id} style={styles.summaryCard}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.code}>{course.course_code}</Text>
                          <View style={[styles.pill, { backgroundColor: badgeBg }]}>
                            <Text style={[styles.pillText, { color: badgeColor }]}>
                              {isLimit
                                ? '3-Week Limit Reached'
                                : isWarn
                                ? `Warning: ${course.missed_weeks}/${course.max_missed_weeks} Weeks`
                                : 'Good Standing'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.courseTitleText}>{course.course_title}</Text>
                        <View style={styles.standingMetricsRow}>
                          <Text style={styles.standingMetric}>
                            Attended: <Text style={styles.standingMetricBold}>{course.attended_sessions}/{course.held_sessions}</Text> wks
                          </Text>
                          <Text style={styles.standingMetric}>
                            Missed: <Text style={[styles.standingMetricBold, isLimit ? { color: '#B91C1C' } : isWarn ? { color: C.warn } : null]}>{course.missed_weeks}/{course.max_missed_weeks}</Text> wks
                          </Text>
                        </View>
                      </View>
                    );
                  })}
                  <View style={styles.policyNote}>
                    <IconSymbol name="info.circle" size={14} color={C.sub} />
                    <Text style={styles.policyNoteText}>
                      Students who miss 3 cumulative lecture weeks in a semester require departmental clearance before semester examinations.
                    </Text>
                  </View>
                </View>
              )}

              <Text style={styles.sectionHeading}>Check-In Log</Text>
              {records.length === 0 ? (
                <View style={styles.emptyCard}>
                  <IconSymbol name="checkmark.seal" size={36} color="#94A3B8" />
                  <Text style={styles.emptyTitle}>No Attendance Records Yet</Text>
                  <Text style={styles.emptySub}>Scan a lecture QR code or open a 60s online link to record attendance.</Text>
                </View>
              ) : (
                records.map((rec) => (
                  <View key={rec.attendance_id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.code}>{rec.course_code}</Text>
                      <View
                        style={[
                          styles.pill,
                          { backgroundColor: rec.initial_status === 'confirmed' ? C.successBg : C.warnBg },
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            { color: rec.initial_status === 'confirmed' ? C.success : C.warn },
                          ]}
                        >
                          {rec.initial_status === 'confirmed' ? 'Confirmed' : rec.initial_status}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.sessionTitle}>{rec.session_title}</Text>
                    <Text style={styles.meta}>
                      {rec.delivery_mode === 'online' ? 'Online Session' : 'In-Person Lecture'}  ·  {new Date(rec.checked_in_at).toLocaleString()}
                    </Text>
                    <Text style={styles.meta}>
                      End-of-class check: {rec.final_status}
                    </Text>
                  </View>
                ))
              )}
            </>
          )}
        </View>
      </ScrollView>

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
          title="Attendance History"
          subtitle="Your recorded lecture check-ins."
          icon="checkmark.seal.fill"
          rightAction={
            <TouchableOpacity style={styles.heroRefreshBtn} onPress={onRefresh} disabled={refreshing} activeOpacity={0.75}>
              {refreshing ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <IconSymbol name="refresh" size={18} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          }
          badges={[
            { icon: 'calendar', label: `${records.length} Session${records.length === 1 ? '' : 's'}` },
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
  heroRefreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentWrap: { flex: 1, padding: 16, backgroundColor: C.bg },
  summarySection: { marginBottom: 18 },
  sectionHeading: { fontSize: 13, fontWeight: '700', color: C.sub, textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 8 },
  summaryCard: {
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    marginBottom: 8,
  },
  courseTitleText: { fontSize: 14, fontWeight: '700', color: C.text, marginTop: 2, marginBottom: 6 },
  standingMetricsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  standingMetric: { fontSize: 12, color: C.sub },
  standingMetricBold: { fontWeight: '700', color: C.text },
  policyNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 10,
    marginTop: 2,
  },
  policyNoteText: { flex: 1, fontSize: 11.5, color: C.sub, lineHeight: 16 },
  center: { paddingVertical: 40, alignItems: 'center' },
  emptyCard: {
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 28,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: C.text },
  emptySub: { fontSize: 12, color: C.sub, textAlign: 'center' },
  card: {
    backgroundColor: C.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 15,
    marginBottom: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  code: { fontSize: 12, fontWeight: '800', color: C.primary },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontSize: 10, fontWeight: '800' },
  sessionTitle: { fontSize: 15, fontWeight: '700', color: C.text, marginBottom: 6 },
  meta: { fontSize: 12, color: C.sub, marginTop: 2 },
});
