import { useEffect, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors } from './theme';
import { Choices, NotesField, Sheet, formStyles as styles } from './LogModals';
import { type MilkBag, formatDayLabel, newId, parseOunces } from './helpers';

const DAY = 24 * 60 * 60 * 1000;
const PLACES = { fridge: 'Fridge', freezer: 'Freezer' };
type Place = keyof typeof PLACES;

type BagModalProps = {
  visible: boolean;
  editing: MilkBag | null; // null means a new bag
  onSave: (bag: MilkBag) => void;
  onClose: () => void;
};

// The form for adding or editing a bag of milk
export default function BagModal({ visible, editing, onSave, onClose }: BagModalProps) {
  const [ounces, setOunces] = useState('');
  const [pumpedAt, setPumpedAt] = useState(Date.now());
  const [place, setPlace] = useState<Place>('freezer');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!visible) return;
    setOunces(editing ? String(editing.ounces) : '');
    setPumpedAt(editing?.pumpedAt ?? Date.now());
    setPlace(editing?.status === 'fridge' ? 'fridge' : 'freezer');
    setNotes(editing?.notes ?? '');
  }, [visible, editing]);

  const amount = parseOunces(ounces);
  const now = Date.now();
  // The place can only be picked for new bags or ones still in the fridge or freezer
  const canPickPlace =
    editing === null || editing.status === 'fridge' || editing.status === 'freezer';

  function save() {
    if (amount === undefined || amount <= 0) return;
    if (editing) {
      // Work out when the freezer clock started
      let frozenAt = editing.frozenAt;
      if (canPickPlace && place === 'fridge') frozenAt = undefined;
      else if (canPickPlace && editing.status === 'fridge')
        frozenAt = now; // just moved to freezer
      else if (frozenAt === editing.pumpedAt) frozenAt = pumpedAt; // went straight to the freezer
      onSave({
        ...editing,
        ounces: amount,
        pumpedAt,
        notes: notes.trim() || undefined,
        status: canPickPlace ? place : editing.status,
        frozenAt,
      });
    } else {
      onSave({
        id: newId(),
        pumpedAt,
        ounces: amount,
        status: place,
        // A bag added straight to the freezer counts as frozen on the day it was pumped
        frozenAt: place === 'freezer' ? pumpedAt : undefined,
        notes: notes.trim() || undefined,
      });
    }
  }

  return (
    <Sheet
      visible={visible}
      title={editing ? 'Edit bag' : 'Add a bag'}
      canSave={amount !== undefined && amount > 0}
      onSave={save}
      onClose={onClose}
    >
      <Text style={styles.label}>Ounces</Text>
      <TextInput
        style={styles.input}
        value={ounces}
        onChangeText={setOunces}
        keyboardType="decimal-pad"
        placeholder="e.g. 4"
        placeholderTextColor={colors.textFaint}
      />

      <Text style={styles.label}>Pumped on</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Pressable
          onPress={() => setPumpedAt(pumpedAt - DAY)}
          hitSlop={8}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <Text style={{ color: colors.text, fontSize: 16, flex: 1, textAlign: 'center' }}>
          {new Date(pumpedAt).toDateString() === new Date(now).toDateString()
            ? 'Today'
            : formatDayLabel(pumpedAt, now)}
        </Text>
        <Pressable
          onPress={() => setPumpedAt(Math.min(now, pumpedAt + DAY))}
          hitSlop={8}
          style={{
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="chevron-forward" size={20} color={colors.text} />
        </Pressable>
      </View>

      {canPickPlace && (
        <>
          <Text style={styles.label}>Stored in</Text>
          <Choices options={PLACES} value={place} onChange={setPlace} />
        </>
      )}

      <NotesField value={notes} onChange={setNotes} />
    </Sheet>
  );
}
