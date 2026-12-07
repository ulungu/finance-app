import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Stack, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, TextInput, View } from 'react-native';

import {
  Button,
  ChipGroup,
  FormField,
  IconBadge,
  IconColorPicker,
  Screen,
  ThemedText,
  ToggleRow,
} from '@/components';
import type { CategoryKind } from '@/domain/types';
import { fmt, t } from '@/i18n';
import { categoriesRepository, type SubcategoryDraft } from '@/repositories/categories';
import { useTheme } from '@/theme';

export const CATEGORY_ICONS = [
  'cart', 'food', 'coffee', 'silverware-fork-knife', 'bus', 'car', 'gas-station', 'home', 'flash', 'water',
  'fire', 'cellphone', 'wifi', 'heart-pulse', 'pill', 'tshirt-crew', 'shopping', 'gift', 'ticket', 'filmstrip',
  'dumbbell', 'paw', 'baby-carriage', 'school', 'airplane', 'beach', 'book-open-variant', 'gamepad-variant',
  'hammer-wrench', 'cash', 'briefcase', 'tools', 'hand-heart', 'bank', 'chart-line', 'sale', 'tag',
];

const f = t.categories.form;

export function CategoryForm({ id, initialKind }: { id: string; initialKind: CategoryKind }) {
  const theme = useTheme();
  const isNew = id === 'new';
  const [loaded, setLoaded] = useState(isNew);
  const [notFound, setNotFound] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<CategoryKind>(initialKind);
  const [icon, setIcon] = useState('cart');
  const [color, setColor] = useState('#E0457A');
  const [archived, setArchived] = useState(false);
  const [subs, setSubs] = useState<SubcategoryDraft[]>([]);
  const [newSub, setNewSub] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (isNew) return;
    void (async () => {
      const c = await categoriesRepository.get(id);
      if (!c || c.deleted) return setNotFound(true);
      setName(c.name);
      setKind(c.kind);
      setIcon(c.icon);
      setColor(c.color);
      setArchived(c.archived);
      const list = await categoriesRepository.listSubcategories(id);
      setSubs(list.map((s) => ({ id: s.id, name: s.name, icon: s.icon })));
      setLoaded(true);
    })();
  }, [id, isNew]);

  function addSub() {
    const n = newSub.trim();
    if (!n) return;
    setSubs((p) => [...p, { name: n, icon }]);
    setNewSub('');
  }

  async function save() {
    const trimmed = name.trim();
    if (!trimmed) return setNameError(f.nameRequired);
    setSaving(true);
    try {
      await categoriesRepository.save(isNew ? null : id, { name: trimmed, kind, icon, color, archived }, subs);
      router.back();
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    const hasOps = await categoriesRepository.hasTransactions(id);
    Alert.alert(fmt(f.deleteConfirm, { name }), hasOps ? f.deleteHasOps : f.deleteNoOps, [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: hasOps ? t.common.archive : t.common.delete,
        style: 'destructive',
        onPress: async () => {
          await categoriesRepository.remove(id);
          router.back();
        },
      },
    ]);
  }

  if (notFound) {
    return (
      <Screen>
        <ThemedText>{f.notFound}</ThemedText>
      </Screen>
    );
  }
  if (!loaded) return <Screen>{null}</Screen>;

  const section = { marginTop: theme.spacing.lg, marginBottom: theme.spacing.sm } as const;

  return (
    <Screen>
      <Stack.Screen options={{ title: isNew ? f.newTitle : f.editTitle }} />

      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.md }}>
        <View style={{ paddingTop: 22 }}>
          <IconBadge icon={icon} color={color} size={48} />
        </View>
        <View style={{ flex: 1 }}>
          <FormField
            label={f.name}
            placeholder={f.namePlaceholder}
            value={name}
            onChangeText={(v) => {
              setName(v);
              setNameError(null);
            }}
            error={nameError}
            autoFocus={isNew}
          />
        </View>
      </View>

      {isNew && (
        <>
          <ThemedText variant="caption" style={section}>{f.kind}</ThemedText>
          <ChipGroup<CategoryKind>
            value={kind}
            onChange={setKind}
            options={[
              { value: 'expense', label: t.categories.expense },
              { value: 'income', label: t.categories.income },
            ]}
          />
        </>
      )}

      <ThemedText variant="caption" style={section}>{f.subcategories}</ThemedText>
      <View style={{ backgroundColor: theme.colors.surface, borderRadius: theme.radius.lg, overflow: 'hidden' }}>
        {subs.map((s, i) => (
          <View
            key={s.id ?? `new-${i}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.md,
              paddingHorizontal: theme.spacing.lg,
              paddingVertical: theme.spacing.sm,
            }}
          >
            <IconBadge icon={s.icon} color={color} size={32} />
            <ThemedText style={{ flex: 1 }}>{s.name}</ThemedText>
            <Pressable onPress={() => setSubs((p) => p.filter((_, j) => j !== i))} hitSlop={8}>
              <MaterialCommunityIcons name="close" size={20} color={theme.colors.textMuted} />
            </Pressable>
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: theme.spacing.lg, gap: theme.spacing.md }}>
          <MaterialCommunityIcons name="plus" size={20} color={theme.colors.primary} />
          <TextInput
            value={newSub}
            onChangeText={setNewSub}
            onSubmitEditing={addSub}
            placeholder={f.subPlaceholder}
            placeholderTextColor={theme.colors.textMuted}
            returnKeyType="done"
            style={{
            fontFamily: 'Manrope_400Regular', flex: 1, paddingVertical: theme.spacing.md, color: theme.colors.text, fontSize: theme.fontSize.md }}
          />
          {newSub.trim() ? (
            <Pressable onPress={addSub} hitSlop={8}>
              <ThemedText style={{ color: theme.colors.primary }}>{f.subAdd}</ThemedText>
            </Pressable>
          ) : null}
        </View>
      </View>

      <ThemedText variant="caption" style={section}>{f.look}</ThemedText>
      <IconColorPicker icons={CATEGORY_ICONS} icon={icon} color={color} onIcon={setIcon} onColor={setColor} />

      {!isNew && (
        <View style={{ marginTop: theme.spacing.lg }}>
          <ToggleRow label={f.archived} hint={f.archivedHint} value={archived} onChange={setArchived} />
        </View>
      )}

      <View style={{ gap: theme.spacing.md, marginTop: theme.spacing.xl, marginBottom: theme.spacing.xxl }}>
        <Button title={t.common.save} onPress={save} disabled={saving} />
        {!isNew && <Button title={f.delete} kind="danger" onPress={remove} />}
      </View>
    </Screen>
  );
}
