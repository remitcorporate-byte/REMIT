import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import type { ThemeColors } from '@/src/constants/theme';
import { hapticLight } from '@/src/lib/haptics';
import { useColors } from '@/src/theme/theme-provider';
import type { Bank } from '@/src/types/api';

export function BankPicker({
  banks,
  selectedCode,
  selectedName,
  onSelect,
}: {
  banks: Bank[];
  selectedCode: string;
  selectedName: string;
  onSelect: (bank: Bank) => void;
}) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return banks;
    return banks.filter((b) => b.name.toLowerCase().includes(q) || b.code.toLowerCase().includes(q));
  }, [banks, query]);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Bank</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          hapticLight();
          setOpen(true);
        }}
        style={styles.trigger}>
        <View style={styles.triggerCopy}>
          <Text numberOfLines={1} style={selectedName ? styles.triggerValue : styles.triggerPlaceholder}>
            {selectedName || 'Select a Nigerian bank'}
          </Text>
          {selectedCode ? <Text style={styles.codePill}>{selectedCode}</Text> : null}
        </View>
        <MaterialIcons color={colors.muted} name="keyboard-arrow-down" size={22} />
      </Pressable>

      <Modal animationType="slide" onRequestClose={() => setOpen(false)} presentationStyle="pageSheet" visible={open}>
        <SafeAreaView style={styles.modalSafe}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>Select bank</Text>
            <Pressable hitSlop={10} onPress={() => setOpen(false)}>
              <MaterialIcons color={colors.ink} name="close" size={24} />
            </Pressable>
          </View>
          <View style={styles.searchBox}>
            <MaterialIcons color={colors.muted} name="search" size={20} />
            <TextInput
              autoFocus
              onChangeText={setQuery}
              placeholder="Search bank name or code (e.g. GTBank, 058)"
              placeholderTextColor={colors.placeholder}
              style={styles.searchInput}
              value={query}
            />
          </View>
          <FlatList
            data={filtered}
            keyboardShouldPersistTaps="handled"
            keyExtractor={(item) => `${item.code}-${item.name}`}
            ListEmptyComponent={<Text style={styles.empty}>No matching banks found.</Text>}
            renderItem={({ item }) => {
              const active = item.code === selectedCode;
              return (
                <Pressable
                  onPress={() => {
                    hapticLight();
                    onSelect(item);
                    setOpen(false);
                    setQuery('');
                  }}
                  style={[styles.bankRow, active && styles.bankRowActive]}>
                  <Text style={styles.bankName}>{item.name}</Text>
                  <Text style={styles.codePill}>{item.code}</Text>
                </Pressable>
              );
            }}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 7 },
    label: { color: colors.label, fontSize: 13, fontWeight: '700' },
    trigger: {
      alignItems: 'center',
      backgroundColor: colors.surfaceWarm,
      borderColor: colors.lineStrong,
      borderRadius: 12,
      borderWidth: 1,
      flexDirection: 'row',
      justifyContent: 'space-between',
      minHeight: 48,
      paddingHorizontal: 14,
    },
    triggerCopy: { alignItems: 'center', flex: 1, flexDirection: 'row', gap: 8 },
    triggerValue: { color: colors.ink, flexShrink: 1, fontSize: 15, fontWeight: '600' },
    triggerPlaceholder: { color: colors.placeholder, fontSize: 15 },
    codePill: {
      backgroundColor: colors.primarySoft,
      borderRadius: 6,
      color: colors.primary,
      fontSize: 11,
      fontWeight: '800',
      overflow: 'hidden',
      paddingHorizontal: 7,
      paddingVertical: 3,
    },
    modalSafe: { backgroundColor: colors.background, flex: 1 },
    modalHeader: {
      alignItems: 'center',
      borderBottomColor: colors.line,
      borderBottomWidth: 1,
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 14,
    },
    modalTitle: { color: colors.ink, fontSize: 18, fontWeight: '800' },
    searchBox: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderRadius: 12,
      borderWidth: 1,
      flexDirection: 'row',
      gap: 8,
      margin: 16,
      paddingHorizontal: 12,
    },
    searchInput: { color: colors.ink, flex: 1, fontSize: 15, minHeight: 46 },
    bankRow: {
      alignItems: 'center',
      borderBottomColor: colors.lineSoft,
      borderBottomWidth: 1,
      flexDirection: 'row',
      justifyContent: 'space-between',
      paddingHorizontal: 18,
      paddingVertical: 14,
    },
    bankRowActive: { backgroundColor: colors.primarySoft },
    bankName: { color: colors.ink, flex: 1, fontSize: 15, fontWeight: '600', paddingRight: 10 },
    empty: { color: colors.muted, padding: 24, textAlign: 'center' },
  });
}
