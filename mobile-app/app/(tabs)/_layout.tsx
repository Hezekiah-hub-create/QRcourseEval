import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { NativeTabs } from 'expo-router/native-tabs';
import React from 'react';

const ACTIVE = '#000066';
const INACTIVE = '#1E293B';

/**
 * Native OS bottom tab bar:
 * - On iOS 26+: renders Apple's genuine native Liquid Glass UITabBar
 *   with real optical refraction, lens distortion, and interactive selection pill.
 * - Icon-only layout (hidden labels, preserved for VoiceOver / accessibility).
 * - On Android: renders the native Material 3 bottom navigation bar.
 */
export default function TabLayout() {
  return (
    <NativeTabs
      tintColor={ACTIVE}
      iconColor={{ default: INACTIVE, selected: ACTIVE }}
      minimizeBehavior="never"
      labelVisibilityMode="unlabeled"
      indicatorColor="rgba(0, 0, 102, 0.12)"
      blurEffect="systemChromeMaterialLight"
    >
      <NativeTabs.Trigger
        name="index"
        disableAutomaticContentInsets
        contentStyle={{ backgroundColor: '#F8FAFC' }}
      >
        <NativeTabs.Trigger.Label hidden>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'house', selected: 'house.fill' }}
          src={<NativeTabs.Trigger.VectorIcon family={MaterialIcons} name="home" />}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="check-in"
        disableAutomaticContentInsets
        contentStyle={{ backgroundColor: '#F8FAFC' }}
      >
        <NativeTabs.Trigger.Label hidden>Check-In</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf="qrcode.viewfinder"
          src={<NativeTabs.Trigger.VectorIcon family={MaterialIcons} name="qr-code-scanner" />}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="attendance"
        disableAutomaticContentInsets
        contentStyle={{ backgroundColor: '#F8FAFC' }}
      >
        <NativeTabs.Trigger.Label hidden>Attendance</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'checkmark.seal', selected: 'checkmark.seal.fill' }}
          src={<NativeTabs.Trigger.VectorIcon family={MaterialIcons} name="verified" />}
        />
      </NativeTabs.Trigger>

      <NativeTabs.Trigger
        name="profile"
        disableAutomaticContentInsets
        contentStyle={{ backgroundColor: '#F8FAFC' }}
      >
        <NativeTabs.Trigger.Label hidden>Profile</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon
          sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }}
          src={<NativeTabs.Trigger.VectorIcon family={MaterialIcons} name="account-circle" />}
        />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
