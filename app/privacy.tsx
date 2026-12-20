import { ScrollView, StyleSheet, Text } from 'react-native';

import { usePalette } from '@/src/ui/theme';

export default function PrivacyScreen() {
  const palette = usePalette();
  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.title, { color: palette.text }]}>TouchGrass privacy</Text>
      <Text style={[styles.body, { color: palette.muted }]}>
        TouchGrass reads step counts, workouts, and active energy from Apple Health or Health Connect so exercise can
        become ’Gress. The app does not write health data, does not create an account, and does not send health data to a
        server. Progress is stored on this device.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    gap: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
  },
});
