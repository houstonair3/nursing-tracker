import { StyleSheet, Text, TextInput, View } from 'react-native';
import { colors } from './theme';

type DetailsFieldsProps = {
  leftOunces: string;
  rightOunces: string;
  notes: string;
  onChangeLeft: (text: string) => void;
  onChangeRight: (text: string) => void;
  onChangeNotes: (text: string) => void;
};

// The ounces and notes fields, used on the feed summary and in the History edit box
export default function DetailsFields(props: DetailsFieldsProps) {
  return (
    <>
      <View style={styles.ouncesRow}>
        <View style={styles.ouncesField}>
          <Text style={styles.label}>Left ounces</Text>
          <TextInput
            style={styles.input}
            value={props.leftOunces}
            onChangeText={props.onChangeLeft}
            keyboardType="decimal-pad"
            placeholder="e.g. 2.5"
            placeholderTextColor={colors.textFaint}
          />
        </View>
        <View style={styles.ouncesField}>
          <Text style={styles.label}>Right ounces</Text>
          <TextInput
            style={styles.input}
            value={props.rightOunces}
            onChangeText={props.onChangeRight}
            keyboardType="decimal-pad"
            placeholder="e.g. 2.5"
            placeholderTextColor={colors.textFaint}
          />
        </View>
      </View>

      <Text style={styles.label}>Notes</Text>
      <TextInput
        style={[styles.input, styles.notes]}
        value={props.notes}
        onChangeText={props.onChangeNotes}
        multiline
        placeholder="Anything worth remembering"
        placeholderTextColor={colors.textFaint}
      />
    </>
  );
}

const styles = StyleSheet.create({
  ouncesRow: { flexDirection: 'row', gap: 12 },
  ouncesField: { flex: 1 },
  label: { color: colors.textSoft, fontSize: 14, marginTop: 16, marginBottom: 6 },
  input: {
    backgroundColor: colors.surface,
    color: colors.text,
    fontSize: 16,
    borderRadius: 10,
    padding: 12,
  },
  notes: { height: 90, textAlignVertical: 'top' },
});