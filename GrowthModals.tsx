import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { colors } from './theme';
import { DateStepper, NotesField, Sheet, formStyles as styles } from './LogModals';
import { type GrowthEntry, type VaccineEntry, newId, parseOunces } from './helpers';

// Reads a typed number like "21.5". Returns undefined if the box is empty, not a number, or negative.
function readNumber(text: string) {
  const value = parseOunces(text);
  return value !== undefined && value >= 0 ? value : undefined;
}

type GrowthModalProps = {
  visible: boolean;
  editing: GrowthEntry | null; // null means a new entry
  onSave: (entry: GrowthEntry) => void;
  onClose: () => void;
};

export function GrowthModal({ visible, editing, onSave, onClose }: GrowthModalProps) {
  const [time, setTime] = useState(Date.now());
  const [pounds, setPounds] = useState('');
  const [ounces, setOunces] = useState('');
  const [length, setLength] = useState('');
  const [head, setHead] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!visible) return;
    const weight = editing?.weightOz;
    setTime(editing?.time ?? Date.now());
    setPounds(weight !== undefined ? String(Math.floor(weight / 16)) : '');
    setOunces(
      weight !== undefined
        ? String(Math.round((weight - Math.floor(weight / 16) * 16) * 10) / 10)
        : '',
    );
    setLength(editing?.lengthIn !== undefined ? String(editing.lengthIn) : '');
    setHead(editing?.headIn !== undefined ? String(editing.headIn) : '');
    setNotes(editing?.notes ?? '');
  }, [visible, editing]);

  // Weight is saved in total ounces. Either box can be left empty (8 lb, or 140 oz).
  const lb = pounds.trim() === '' ? 0 : readNumber(pounds);
  const oz = ounces.trim() === '' ? 0 : readNumber(ounces);
  const hasWeight = pounds.trim() !== '' || ounces.trim() !== '';
  const weightOz =
    hasWeight && lb !== undefined && oz !== undefined
      ? Math.round((lb * 16 + oz) * 10) / 10
      : undefined;
  const lengthIn = readNumber(length) || undefined; // 0 counts as empty
  const headIn = readNumber(head) || undefined;
  const canSave =
    (weightOz !== undefined && weightOz > 0) || lengthIn !== undefined || headIn !== undefined;

  function save() {
    if (!canSave) return;
    onSave({
      id: editing?.id ?? newId(),
      time,
      weightOz: weightOz && weightOz > 0 ? weightOz : undefined,
      lengthIn,
      headIn,
      notes: notes.trim() || undefined,
    });
  }

  const numberBox = (value: string, onChange: (text: string) => void, placeholder: string) => (
    <TextInput
      style={[styles.input, { flex: 1 }]}
      value={value}
      onChangeText={onChange}
      keyboardType="decimal-pad"
      placeholder={placeholder}
      placeholderTextColor={colors.textFaint}
    />
  );

  return (
    <Sheet
      visible={visible}
      title={editing ? 'Edit measurement' : 'Add a measurement'}
      canSave={canSave}
      onSave={save}
      onClose={onClose}
    >
      <Text style={styles.label}>Measured on</Text>
      <DateStepper value={time} onChange={setTime} />

      <Text style={styles.label}>Weight</Text>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        {numberBox(pounds, setPounds, 'lb')}
        {numberBox(ounces, setOunces, 'oz')}
      </View>

      <Text style={styles.label}>Length (inches)</Text>
      {numberBox(length, setLength, 'Optional, e.g. 21.5')}

      <Text style={styles.label}>Head size (inches)</Text>
      {numberBox(head, setHead, 'Optional, e.g. 14.2')}

      <NotesField value={notes} onChange={setNotes} />
    </Sheet>
  );
}

type VaccineModalProps = {
  visible: boolean;
  editing: VaccineEntry | null; // null means a new entry
  knownNames: string[]; // vaccine names logged before, shown as quick picks
  onSave: (entry: VaccineEntry) => void;
  onClose: () => void;
};

export function VaccineModal({ visible, editing, knownNames, onSave, onClose }: VaccineModalProps) {
  const [time, setTime] = useState(Date.now());
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!visible) return;
    setTime(editing?.time ?? Date.now());
    setName(editing?.name ?? '');
    setDose(editing?.dose ?? '');
    setNotes(editing?.notes ?? '');
  }, [visible, editing]);

  const trimmed = name.trim();

  function save() {
    if (trimmed === '') return;
    onSave({
      id: editing?.id ?? newId(),
      time,
      name: trimmed,
      dose: dose.trim() || undefined,
      notes: notes.trim() || undefined,
    });
  }

  return (
    <Sheet
      visible={visible}
      title={editing ? 'Edit vaccine' : 'Log a vaccine'}
      canSave={trimmed !== ''}
      onSave={save}
      onClose={onClose}
    >
      <Text style={styles.label}>Given on</Text>
      <DateStepper value={time} onChange={setTime} />

      <Text style={styles.label}>Vaccine</Text>
      {knownNames.length > 0 && (
        <View style={[styles.choiceRow, { marginBottom: 8 }]}>
          {knownNames.map((known) => (
            <Pressable
              key={known}
              onPress={() => setName(known)}
              style={[styles.choice, known === trimmed && styles.choiceActive]}
            >
              <Text style={styles.choiceLabel}>{known}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <TextInput
        style={styles.input}
        value={name}
        onChangeText={setName}
        placeholder="Name as written on the visit summary"
        placeholderTextColor={colors.textFaint}
      />

      <Text style={styles.label}>Dose</Text>
      <TextInput
        style={styles.input}
        value={dose}
        onChangeText={setDose}
        placeholder="Optional, e.g. 1st dose"
        placeholderTextColor={colors.textFaint}
      />

      <NotesField value={notes} onChange={setNotes} />
    </Sheet>
  );
}
