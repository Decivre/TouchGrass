import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { UPGRADES } from '@/src/game/constants';
import { formatGress, formatRate, gressPerStep, upgradeCost } from '@/src/game/engine';
import { useGame } from '@/src/state/GameProvider';
import { usePalette } from '@/src/ui/theme';

export default function UpgradesScreen() {
  const palette = usePalette();
  const { save, purchase } = useGame();
  const rate = gressPerStep(save.upgrades);

  return (
    <ScrollView style={{ backgroundColor: palette.background }} contentContainerStyle={styles.content}>
      <Text style={[styles.balance, { color: palette.gold }]}>{formatGress(save.gress)}</Text>
      <Text style={[styles.rate, { color: palette.muted }]}>Current rate {formatRate(rate)}</Text>

      {UPGRADES.map((upgrade) => {
        const owned = save.upgrades[upgrade.id];
        const cost = upgradeCost(upgrade.id, owned);
        const affordable = save.gress >= cost;
        return (
          <View key={upgrade.id} style={[styles.card, { backgroundColor: palette.card, borderColor: palette.border }]}>
            <View style={styles.header}>
              <Text style={[styles.name, { color: palette.text }]}>{upgrade.name}</Text>
              <Text style={[styles.owned, { color: palette.muted }]}>Owned {owned}</Text>
            </View>
            <Text style={[styles.body, { color: palette.muted }]}>{upgrade.description}</Text>
            <Text style={[styles.effect, { color: palette.tint }]}>
              +{upgrade.gressPerStep.toFixed(2)} ’Gress per step
            </Text>
            <Pressable
              disabled={!affordable}
              onPress={() => void purchase(upgrade.id)}
              style={[
                styles.buy,
                { backgroundColor: affordable ? palette.tint : palette.border },
              ]}>
              <Text style={[styles.buyText, { color: affordable ? '#fff' : palette.muted }]}>
                Buy for {formatGress(cost)}
              </Text>
            </Pressable>
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: 20,
    gap: 14,
    paddingBottom: 40,
  },
  balance: {
    fontSize: 28,
    fontWeight: '800',
  },
  rate: {
    marginTop: -8,
    marginBottom: 4,
  },
  card: {
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  name: {
    fontSize: 18,
    fontWeight: '800',
  },
  owned: {
    fontSize: 13,
    fontWeight: '600',
  },
  body: {
    fontSize: 14,
    lineHeight: 20,
  },
  effect: {
    fontSize: 14,
    fontWeight: '700',
  },
  buy: {
    marginTop: 4,
    borderRadius: 999,
    alignItems: 'center',
    paddingVertical: 12,
  },
  buyText: {
    fontWeight: '700',
  },
});
