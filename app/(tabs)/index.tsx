import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { formatGress, formatRate } from '@/src/game/engine';
import { useGame } from '@/src/state/GameProvider';
import { PermissionBanner } from '@/src/ui/PermissionBanner';
import { usePalette } from '@/src/ui/theme';

export default function StatusScreen() {
  const palette = usePalette();
  const { ready, save, todaySteps, gressPerStep, lastEvents, lastError, sourceLabel, syncNow } = useGame();

  if (!ready) {
    return (
      <View style={[styles.centered, { backgroundColor: palette.background }]}>
        <ActivityIndicator color={palette.tint} />
      </View>
    );
  }

  const recent = lastEvents.filter((event) => event.type === 'steps' || (event.type === 'workout' && event.gress > 0)).slice(-4);

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.kicker, { color: palette.muted }]}>TouchGrass</Text>
      <Text style={[styles.balance, { color: palette.gold }]}>{formatGress(save.gress)}</Text>
      <Text style={[styles.subtle, { color: palette.muted }]}>Lifetime {formatGress(save.lifetimeGress)}</Text>

      <View style={styles.stats}>
        <Stat label="Today’s steps" value={todaySteps.toLocaleString()} palette={palette} />
        <Stat label="Current rate" value={formatRate(gressPerStep)} palette={palette} />
      </View>

      <PermissionBanner />

      {lastError ? <Text style={[styles.error, { color: palette.danger }]}>{lastError}</Text> : null}

      <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
        <Text style={[styles.cardTitle, { color: palette.text }]}>How earning works</Text>
        <Text style={[styles.cardBody, { color: palette.muted }]}>
          Before allies or equipment, one step is worth 1 ’Gress, and 1 ’Gress is the calories in one step. Allies add
          ’Gress per step from legs, upgrade level, and thresholds, and they treat workout step-equivalents as steps.
          Equipment multiplies only the exercise types it matches. Walks and runs already counted as steps do not pay a
          second time.
        </Text>
      </View>

      {recent.length > 0 ? (
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
          <Text style={[styles.cardTitle, { color: palette.text }]}>Latest earnings</Text>
          {recent.map((event, index) => (
            <Text key={`${event.type}-${index}`} style={[styles.cardBody, { color: palette.muted }]}>
              {event.type === 'steps'
                ? `${event.steps.toLocaleString()} steps → ${formatGress(event.gress)}`
                : `${event.workout.activityType} → ${formatGress(event.gress)}`}
            </Text>
          ))}
        </View>
      ) : null}

      <Pressable style={[styles.sync, { backgroundColor: palette.tint }]} onPress={() => void syncNow()}>
        <Text style={styles.syncText}>Sync health data</Text>
      </Pressable>
    </ScrollView>
  );
}

function Stat({
  label,
  value,
  palette,
}: {
  label: string;
  value: string;
  palette: ReturnType<typeof usePalette>;
}) {
  return (
    <View style={[styles.stat, { backgroundColor: palette.card, borderColor: palette.border }]}>
      <Text style={[styles.statLabel, { color: palette.muted }]}>{label}</Text>
      <Text style={[styles.statValue, { color: palette.text }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    padding: 20,
    gap: 14,
    paddingBottom: 40,
  },
  kicker: {
    fontSize: 14,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    fontWeight: '700',
  },
  balance: {
    fontSize: 40,
    fontWeight: '800',
  },
  subtle: {
    marginTop: -8,
    fontSize: 14,
  },
  stats: {
    flexDirection: 'row',
    gap: 12,
  },
  stat: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    gap: 6,
  },
  statLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  cardBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  error: {
    fontSize: 14,
  },
  sync: {
    borderRadius: 999,
    alignItems: 'center',
    paddingVertical: 14,
  },
  syncText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
});
