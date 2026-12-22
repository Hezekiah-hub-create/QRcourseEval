// @ts-nocheck
import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconSymbol } from './ui/icon-symbol';

const C = {
  primary: '#000066',
  white: '#FFFFFF',
};

/**
 * Shared edge-to-edge HTU navy curved hero header matching `app/(tabs)/profile.tsx`
 * (translucent heroCircle1 & heroCircle2, light status bar bleed, 24px bottom corners).
 */
export default function PageHeroHeader({
  title,
  subtitle,
  eyebrow,
  icon,
  showBack = false,
  onBack,
  rightAction,
  badges = [],
  compact = false,
  extraBottomPadding = 0,
}) {
  const insets = useSafeAreaInsets();
  const topPad = Math.max(insets.top + 32, compact ? 72 : 84);

  return (
    <View
      style={[
        styles.hero,
        {
          paddingTop: topPad,
          paddingBottom: (compact ? 18 : 22) + extraBottomPadding,
          minHeight: topPad + 100,
        },
      ]}
    >
      {(showBack || rightAction) && (
        <View style={[styles.navRow, { top: topPad + 6 }]} pointerEvents="box-none">
          {showBack ? (
            <TouchableOpacity style={styles.iconBtn} onPress={onBack} activeOpacity={0.75}>
              <IconSymbol name="chevron.left" size={20} color={C.white} />
            </TouchableOpacity>
          ) : (
            <View style={{ width: 38 }} />
          )}
          <View style={{ flex: 1 }} />
          {rightAction ? rightAction : <View style={{ width: 38 }} />}
        </View>
      )}
      <View style={styles.centerContent}>
        {icon && (
          <View style={styles.heroIconWrap}>
            <IconSymbol name={icon} size={22} color={C.white} />
          </View>
        )}
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text style={styles.heroTitle}>{title}</Text>
        {subtitle ? <Text style={styles.heroSubtitle}>{subtitle}</Text> : null}

        {badges.length > 0 && (
          <View style={styles.heroBadges}>
            {badges.map((b, idx) => (
              <View
                key={idx}
                style={[
                  styles.heroBadge,
                  { backgroundColor: idx === 0 ? 'rgba(255,255,255,0.25)' : 'rgba(255,255,255,0.15)' },
                ]}
              >
                {b.icon && <IconSymbol name={b.icon} size={13} color={C.white} />}
                <Text style={styles.heroBadgeText}>{b.label}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    backgroundColor: C.primary,
    paddingHorizontal: 20,
    overflow: 'hidden',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
    zIndex: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 5,
  },
  navRow: {
    position: 'absolute',
    left: 20,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerContent: {
    alignItems: 'center',
  },
  heroIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.75)',
    marginBottom: 4,
    letterSpacing: 0.3,
  },
  heroTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: C.white,
    textAlign: 'center',
    marginBottom: 3,
  },
  heroSubtitle: {
    fontSize: 12.5,
    color: 'rgba(255,255,255,0.78)',
    textAlign: 'center',
    lineHeight: 17,
    maxWidth: 320,
    marginBottom: 8,
  },
  heroBadges: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 2,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  heroBadgeText: {
    fontSize: 11,
    color: C.white,
    fontWeight: '600',
  },
});
