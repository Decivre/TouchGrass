import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { ALLIES } from '@/src/game/constants';
import {
  allyCost,
  allyGressPerStep,
  allyHighestLevel,
  allyMaxLevel,
  allyMultiplier,
  allyThresholdMultiplier,
  formatGress,
  formatRate,
} from '@/src/game/engine';
import { useGame } from '@/src/state/GameProvider';
import { AllyPortrait } from '@/src/ui/AllyPortrait';
import { usePalette } from '@/src/ui/theme';

export default function AlliesScreen() {
  const palette = usePalette();
  const { save, purchaseAlly } = useGame();
  const rate = allyMultiplier(save.allies);

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.balance, { color: palette.gold }]}>{formatGress(save.gress)}</Text>
      <Text style={[styles.rate, { color: palette.muted }]}>Ally rate {formatRate(rate)}</Text>
      <Text style={[styles.help, { color: palette.muted }]}>
        Each ally adds legs × highest upgrade level × threshold multipliers ’Gress per step. Workouts that equal 100
        steps are treated as 100 steps. This is a starter animal roster. Upgrade levels, costs, and thresholds are still
        temporary stand-ins.
      </Text>

      {ALLIES.map((ally) => {
        const level = allyHighestLevel(save.allies, ally.id);
        const maxLevel = allyMaxLevel(ally.id);
        const cost = allyCost(ally.id, level);
        const atMax = level >= maxLevel;
        const affordable = !atMax && save.gress >= cost;
        const contribution = allyGressPerStep(ally.id, level);
        return (
          <View key={ally.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.header}>
              <View style={styles.titleRow}>
                <AllyPortrait id={ally.id} />
                <Text style={[styles.name, { color: palette.text }]}>{ally.name}</Text>
              </View>
              <Text style={[styles.owned, { color: palette.muted }]}>
                Level {level}/{maxLevel}
              </Text>
            </View>
            <Text style={[styles.body, { color: palette.muted }]}>{ally.description}</Text>
            <Text style={[styles.body, { color: palette.muted }]}>
              {ally.id === 'snake' ? `Spring value: ${ally.legs}` : `Legs: ${ally.legs}`}
            </Text>
            <Text style={[styles.effect, { color: palette.tint }]}>
              {level === 0
                ? 'Adds nothing until the first upgrade'
                : `${contribution.toFixed(2)} ’Gress/step · threshold ×${allyThresholdMultiplier(ally.id, level).toFixed(2)}`}
            </Text>
            <Pressable
              disabled={!affordable}
              onPress={() => void purchaseAlly(ally.id)}
              style={[styles.buy, { backgroundColor: affordable ? palette.tint : palette.border }]}>
              <Text style={[styles.buyText, { color: affordable ? '#fff' : palette.muted }]}>
                {atMax ? 'Highest placeholder level' : `Upgrade for ${formatGress(cost)}`}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 14, paddingBottom: 40 },
  balance: { fontSize: 28, fontWeight: '800' },
  rate: { marginTop: -8 },
  help: { fontSize: 14, lineHeight: 20, marginBottom: 4 },
  card: { borderWidth: 1, borderRadius: 16, padding: 16, gap: 8 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  name: { fontSize: 18, fontWeight: '800' },
  owned: { fontSize: 13, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 20 },
  effect: { fontSize: 14, fontWeight: '700' },
  buy: { marginTop: 4, borderRadius: 999, alignItems: 'center', paddingVertical: 12 },
  buyText: { fontWeight: '700' },
});
