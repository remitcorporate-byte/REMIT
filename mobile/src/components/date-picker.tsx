import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import type { ThemeColors } from '@/src/constants/theme';
import { hapticLight } from '@/src/lib/haptics';
import { useColors } from '@/src/theme/theme-provider';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

function toIsoDate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function endOfMonthDate() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() + 1, 0);
}

function nextFridayDate() {
  const d = new Date();
  const diff = (5 - d.getDay() + 7) % 7 || 7;
  d.setDate(d.getDate() + diff);
  return d;
}

export function DatePickerField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (isoDate: string) => void;
}) {
  const colors = useColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [open, setOpen] = useState(false);
  const now = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(now.getFullYear());
  const [viewMonth, setViewMonth] = useState(now.getMonth());

  const todayStart = useMemo(() => new Date(now.getFullYear(), now.getMonth(), now.getDate()), [now]);

  const calendarCells = useMemo(() => {
    const first = new Date(viewYear, viewMonth, 1);
    const startWeekday = first.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: (Date | null)[] = [];
    for (let i = 0; i < startWeekday; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) cells.push(new Date(viewYear, viewMonth, day));
    return cells;
  }, [viewYear, viewMonth]);

  const stepMonth = (delta: number) => {
    hapticLight();
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const pick = (date: Date) => {
    hapticLight();
    onChange(toIsoDate(date));
    setOpen(false);
  };

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => {
          hapticLight();
          setOpen(true);
        }}
        style={styles.trigger}>
        <Text style={value ? styles.valueText : styles.placeholderText}>{value || 'Choose payday date'}</Text>
        <MaterialIcons color={colors.primary} name="calendar-today" size={19} />
      </Pressable>

      <View style={styles.quickRow}>
        {[
          { label: 'Today', date: todayStart },
          { label: 'Next Friday', date: nextFridayDate() },
          { label: 'End of month', date: endOfMonthDate() },
        ].map((preset) => {
          const iso = toIsoDate(preset.date);
          const active = value === iso;
          return (
            <Pressable
              key={preset.label}
              onPress={() => {
                hapticLight();
                onChange(iso);
              }}
              style={[styles.quickChip, active && styles.quickChipActive]}>
              <Text style={[styles.quickText, active && styles.quickTextActive]}>{preset.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Modal animationType="fade" onRequestClose={() => setOpen(false)} transparent visible={open}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.monthBar}>
              <Pressable hitSlop={10} onPress={() => stepMonth(-1)}>
                <MaterialIcons color={colors.ink} name="chevron-left" size={26} />
              </Pressable>
              <Text style={styles.monthTitle}>
                {MONTHS[viewMonth]} {viewYear}
              </Text>
              <Pressable hitSlop={10} onPress={() => stepMonth(1)}>
                <MaterialIcons color={colors.ink} name="chevron-right" size={26} />
              </Pressable>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((day) => (
                <Text key={day} style={styles.weekDay}>
                  {day}
                </Text>
              ))}
            </View>

            <View style={styles.grid}>
              {calendarCells.map((cell, index) => {
                if (!cell) return <View key={`empty-${index}`} style={styles.cell} />;
                const iso = toIsoDate(cell);
                const disabled = cell < todayStart;
                const selected = value === iso;
                return (
                  <Pressable
                    key={iso}
                    disabled={disabled}
                    onPress={() => pick(cell)}
                    style={[styles.cell, selected && styles.cellSelected, disabled && styles.cellDisabled]}>
                    <Text style={[styles.cellText, selected && styles.cellTextSelected, disabled && styles.cellTextDisabled]}>
                      {cell.getDate()}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable onPress={() => setOpen(false)} style={styles.closeBtn}>
              <Text style={styles.closeText}>Close</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    wrap: { gap: 8 },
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
    valueText: { color: colors.ink, fontSize: 15, fontWeight: '700' },
    placeholderText: { color: colors.placeholder, fontSize: 15 },
    quickRow: { flexDirection: 'row', gap: 8 },
    quickChip: {
      alignItems: 'center',
      backgroundColor: colors.surface,
      borderColor: colors.line,
      borderRadius: 999,
      borderWidth: 1,
      flex: 1,
      paddingVertical: 7,
    },
    quickChipActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
    quickText: { color: colors.muted, fontSize: 11, fontWeight: '700' },
    quickTextActive: { color: colors.primary },
    backdrop: { alignItems: 'center', backgroundColor: 'rgba(5, 15, 34, 0.62)', flex: 1, justifyContent: 'center', padding: 20 },
    sheet: { backgroundColor: colors.surface, borderColor: colors.line, borderRadius: 20, borderWidth: 1, gap: 14, padding: 18, width: '100%', maxWidth: 360 },
    monthBar: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between' },
    monthTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' },
    weekRow: { flexDirection: 'row' },
    weekDay: { color: colors.muted, flex: 1, fontSize: 12, fontWeight: '700', textAlign: 'center' },
    grid: { flexDirection: 'row', flexWrap: 'wrap' },
    cell: { alignItems: 'center', borderRadius: 10, height: 40, justifyContent: 'center', width: '14.285%' },
    cellSelected: { backgroundColor: colors.primary },
    cellDisabled: { opacity: 0.35 },
    cellText: { color: colors.ink, fontSize: 14, fontWeight: '600' },
    cellTextSelected: { color: '#FFFFFF', fontWeight: '800' },
    cellTextDisabled: { color: colors.muted },
    closeBtn: { alignItems: 'center', borderColor: colors.line, borderRadius: 10, borderWidth: 1, paddingVertical: 11 },
    closeText: { color: colors.label, fontSize: 14, fontWeight: '700' },
  });
}
