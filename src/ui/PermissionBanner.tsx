import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useGame } from '../state/GameProvider';
import { usePalette } from './theme';

export function PermissionBanner() {
  const palette = usePalette();
  const { permission, requestHealthAccess, openHealthSettings, sourceLabel, save, simulatorAvailable, setUseSimulator } = useGame();

  if (save.useSimulator) {
    return (
      <View style={[styles.banner, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={[styles.title, { color: palette.text }]}>Simulator is feeding TouchGrass</Text>
        <Text style={[styles.body, { color: palette.muted }]}>
          Steps and workouts come from the development simulator, so you can play without Apple Health or Health Connect.
        </Text>
      </View>
    );
  }

  if (permission === 'granted') {
    return null;
  }

  const copy = bannerCopy(permission, sourceLabel);

  return (
    <View style={[styles.banner, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <Text style={[styles.title, { color: palette.text }]}>{copy.title}</Text>
      <Text style={[styles.body, { color: palette.muted }]}>{copy.body}</Text>
      <View style={styles.row}>
        {copy.primary === 'request' ? (
          <Pressable style={[styles.button, { backgroundColor: palette.tint }]} onPress={() => void requestHealthAccess()}>
            <Text style={styles.buttonText}>Allow health access</Text>
          </Pressable>
        ) : (
          <Pressable style={[styles.button, { backgroundColor: palette.tint }]} onPress={() => void openHealthSettings()}>
            <Text style={styles.buttonText}>{copy.primaryLabel}</Text>
          </Pressable>
        )}
        {simulatorAvailable ? (
          <Pressable
            style={[styles.secondary, { borderColor: palette.border }]}
            onPress={() => void setUseSimulator(true)}>
            <Text style={[styles.secondaryText, { color: palette.text }]}>Use simulator</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function bannerCopy(permission: string, sourceLabel: string) {
  switch (permission) {
    case 'denied':
      return {
        title: 'Health access is off',
        body: `${sourceLabel} did not grant TouchGrass permission to read steps and workouts. You can try again or open settings.`,
        primary: 'settings' as const,
        primaryLabel: 'Open settings',
      };
    case 'needsInstall':
      return {
        title: 'Health Connect is missing',
        body: 'Install Health Connect so TouchGrass can read steps and workouts recorded on this phone.',
        primary: 'settings' as const,
        primaryLabel: 'Get Health Connect',
      };
    case 'needsUpdate':
      return {
        title: 'Health Connect needs an update',
        body: 'Update Health Connect, then return here so steps and workouts can be read.',
        primary: 'settings' as const,
        primaryLabel: 'Update Health Connect',
      };
    case 'unavailable':
      return {
        title: 'Health data is unavailable',
        body: 'This build cannot reach Apple Health or Health Connect. Use a development build on a phone, or the simulator while developing.',
        primary: 'request' as const,
        primaryLabel: 'Allow health access',
      };
    default:
      return {
        title: 'Turn movement into ’Gress',
        body: `TouchGrass reads today’s steps and workouts from ${sourceLabel}. Health data stays on this device.`,
        primary: 'request' as const,
        primaryLabel: 'Allow health access',
      };
  }
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
  },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  button: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
  },
  secondary: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  secondaryText: {
    fontWeight: '600',
  },
});
