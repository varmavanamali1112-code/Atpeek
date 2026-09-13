import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { colors, fonts } from '../theme';
import { CheckIcon, OnTheWayIcon, PinIcon, WrenchIcon, ClockIcon } from './Icon';

const STAGES = [
  { key: 'confirmed', label: 'Confirmed', icon: ClockIcon },
  { key: 'on_the_way', label: 'On the way', icon: OnTheWayIcon },
  { key: 'arrived', label: 'Arrived', icon: PinIcon },
  { key: 'in_progress', label: 'Service in progress', icon: WrenchIcon },
  { key: 'completed', label: 'Completed', icon: CheckIcon },
];

const NEXT_ACTION_LABEL = {
  confirmed: 'Mark as On the Way',
  on_the_way: 'Mark as Arrived',
  arrived: 'Mark as Started',
  in_progress: 'Mark as Completed',
};

/**
 * Premium vertical-stepper booking tracker, shared by both the customer
 * (read-only - no actionable props passed) and the provider (passes
 * onAdvance/advancing to show the "Mark as X" action button beneath the
 * stepper). Same visual design on both sides on purpose - the customer
 * should see exactly the same progress the provider is actually reporting.
 *
 * A cancelled/disputed booking is shown as a distinct terminal banner
 * instead of a stage in this list, since it doesn't fit the normal
 * forward progression at all.
 */
export default function BookingTracker({ stage, onAdvance, advancing }) {
  if (stage === 'cancelled' || stage === 'disputed') {
    return (
      <View style={[styles.terminalBanner, stage === 'cancelled' ? styles.cancelledBanner : styles.disputedBanner]}>
        <Text style={styles.terminalText}>
          {stage === 'cancelled' ? 'This booking was cancelled' : 'This booking is under dispute'}
        </Text>
      </View>
    );
  }

  const currentIdx = STAGES.findIndex((s) => s.key === (stage || 'confirmed'));
  const nextAction = NEXT_ACTION_LABEL[stage || 'confirmed'];

  return (
    <View style={styles.wrap}>
      {STAGES.map((s, i) => {
        const done = i < currentIdx;
        const active = i === currentIdx;
        const StageIcon = s.icon;
        return (
          <View key={s.key} style={styles.row}>
            <View style={styles.railCol}>
              <View style={[styles.dot, done && styles.dotDone, active && styles.dotActive]}>
                <StageIcon size={13} color={done || active ? '#fff' : colors.greyLight} strokeWidth={2.2} />
              </View>
              {i < STAGES.length - 1 && (
                <View style={[styles.line, done && styles.lineDone]} />
              )}
            </View>
            <View style={styles.labelCol}>
              <Text style={[styles.label, (done || active) && styles.labelOn, active && styles.labelActive]}>
                {s.label}
              </Text>
              {active && stage !== 'completed' && (
                <Text style={styles.activeSub}>In progress now</Text>
              )}
            </View>
          </View>
        );
      })}

      {!!onAdvance && !!nextAction && (
        <TouchableOpacity
          style={[styles.advanceBtn, advancing && styles.advanceBtnBusy]}
          onPress={onAdvance}
          disabled={!!advancing}
        >
          <Text style={styles.advanceBtnText}>{advancing ? 'Updating...' : nextAction}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 14 },
  row: { flexDirection: 'row' },
  railCol: { alignItems: 'center', width: 34 },
  dot: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: colors.bg,
    borderWidth: 2, borderColor: colors.border, alignItems: 'center', justifyContent: 'center',
  },
  dotDone: { backgroundColor: colors.green, borderColor: colors.green },
  dotActive: { backgroundColor: colors.teal, borderColor: colors.teal },
  line: { width: 2, flex: 1, minHeight: 22, backgroundColor: colors.border, marginVertical: 2 },
  lineDone: { backgroundColor: colors.green },
  labelCol: { flex: 1, paddingLeft: 12, paddingBottom: 18 },
  label: { fontSize: 13.5, color: colors.greyLight, fontFamily: fonts.bodyMedium, paddingTop: 3 },
  labelOn: { color: colors.black, fontFamily: fonts.bodySemibold },
  labelActive: { color: colors.teal },
  activeSub: { fontSize: 11, color: colors.teal, marginTop: 2 },
  advanceBtn: {
    backgroundColor: colors.teal, borderRadius: 12, paddingVertical: 13,
    alignItems: 'center', marginTop: 4,
  },
  advanceBtnBusy: { opacity: 0.6 },
  advanceBtnText: { color: '#fff', fontSize: 14, fontFamily: fonts.bodySemibold },
  terminalBanner: { borderRadius: 12, padding: 14, marginVertical: 10 },
  cancelledBanner: { backgroundColor: colors.redSoft },
  disputedBanner: { backgroundColor: colors.goldSoft },
  terminalText: { fontSize: 13.5, fontFamily: fonts.bodySemibold, color: colors.black, textAlign: 'center' },
});
