import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t } from '@/i18n';
import { fontFamilyFor, useTheme } from '@/theme';
import { IconBadge } from './IconBadge';
import { ListRow } from './ListRow';
import { Popover, type Anchor } from './Popover';
import { SheetGrabber } from './Sheet';
import { ThemedText } from './ThemedText';

export interface PickerItem {
  id: string;
  title: string;
  subtitle?: string;
  right?: string;
  icon: string;
  color: string;
}

/** Items whose title (or subtitle) contains the query, case-insensitive; the ones that start with it first. */
export function filterPickerItems(items: PickerItem[], query: string): PickerItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return items;
  const hit = items.filter((i) => i.title.toLowerCase().includes(q) || (i.subtitle ?? '').toLowerCase().includes(q));
  return [...hit.filter((i) => i.title.toLowerCase().startsWith(q)), ...hit.filter((i) => !i.title.toLowerCase().startsWith(q))];
}

/** Web: a dropdown under the clicked field with a search box; ↑ ↓ move, Enter picks, Esc closes. */
function PickerDropdown({
  title,
  items,
  anchor,
  selectedId,
  search,
  onPick,
  onClose,
}: {
  title: string;
  items: PickerItem[];
  anchor: Anchor | null;
  selectedId?: string | null;
  search: boolean;
  onPick: (id: string) => void;
  onClose: () => void;
}) {
  const theme = useTheme();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => filterPickerItems(items, query), [items, query]);
  const [active, setActive] = useState(() => Math.max(0, items.findIndex((i) => i.id === selectedId)));
  const index = Math.min(active, Math.max(0, shown.length - 1));
  const ref = useRef({ shown, index, onPick });
  useEffect(() => {
    ref.current = { shown, index, onPick };
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const listener = (e: KeyboardEvent) => {
      const { shown: list, index: i } = ref.current;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (list.length) setActive((i + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        const item = list[i];
        if (item) ref.current.onPick(item.id);
      } else if (e.key !== 'Escape' && !search) {
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', listener, true);
    return () => window.removeEventListener('keydown', listener, true);
  }, [search]);

  const minWidth = Math.max(280, anchor?.width ?? 0);
  return (
    <Popover anchor={anchor} width={Math.min(380, minWidth)} maxHeight={420} onClose={onClose}>
      {search ? (
        <View style={{ padding: 8, paddingBottom: 4 }}>
          <TextInput
            value={query}
            onChangeText={(v) => {
              setQuery(v);
              setActive(0);
            }}
            autoFocus
            placeholder={t.picker.search}
            accessibilityLabel={title}
            placeholderTextColor={theme.colors.textMuted}
            style={{
              height: 38,
              borderRadius: 12,
              paddingHorizontal: 12,
              backgroundColor: theme.colors.background,
              color: theme.colors.text,
              fontFamily: fontFamilyFor('400'),
              fontSize: 14,
            }}
          />
        </View>
      ) : null}
      <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ padding: 6 }} keyboardShouldPersistTaps="handled">
        {shown.length === 0 && <ThemedText variant="caption" style={{ padding: 10 }}>{t.picker.nothing}</ThemedText>}
        {shown.map((item, i) => {
          const on = item.id === selectedId;
          return (
            <Pressable
              key={item.id}
              onPress={() => onPick(item.id)}
              onHoverIn={() => setActive(i)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                paddingHorizontal: 8,
                paddingVertical: 6,
                borderRadius: 12,
                backgroundColor: i === index ? theme.colors.surface2 : on ? theme.colors.primarySoft : 'transparent',
              }}
            >
              <IconBadge icon={item.icon} color={item.color} size={30} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <ThemedText numberOfLines={1} style={{ fontSize: 14, fontWeight: on ? '600' : '500' }}>{item.title}</ThemedText>
                {item.subtitle ? <ThemedText variant="caption" numberOfLines={1} style={{ fontSize: 12 }}>{item.subtitle}</ThemedText> : null}
              </View>
              {item.right ? <ThemedText variant="caption" style={{ fontSize: 13 }}>{item.right}</ThemedText> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </Popover>
  );
}

/**
 * List picker (accounts, categories). Phone: bottom sheet. Web: dropdown under the clicked field
 * (`anchor`), with a search box when `search` is on or the list is long.
 */
export function PickerSheet({
  visible,
  title,
  items,
  onPick,
  onClose,
  anchor,
  selectedId,
  search,
}: {
  visible: boolean;
  title: string;
  items: PickerItem[];
  onPick: (id: string) => void;
  onClose: () => void;
  anchor?: Anchor | null;
  selectedId?: string | null;
  search?: boolean;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  if (Platform.OS === 'web') {
    if (!visible) return null;
    return (
      <PickerDropdown
        title={title}
        items={items}
        anchor={anchor ?? null}
        selectedId={selectedId}
        search={search ?? items.length > 8}
        onPick={onPick}
        onClose={onClose}
      />
    );
  }
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: theme.colors.scrim }} onPress={onClose} />
      <View
        style={{
          maxHeight: '70%',
          backgroundColor: theme.colors.surface,
          borderTopLeftRadius: theme.radius.sheet,
          borderTopRightRadius: theme.radius.sheet,
          paddingBottom: insets.bottom + theme.spacing.md,
        }}
      >
        <SheetGrabber />
        <ThemedText variant="title" style={{ fontSize: 20, padding: theme.spacing.lg, paddingTop: 8 }}>
          {title}
        </ThemedText>
        <FlatList
          data={items}
          keyExtractor={(i) => i.id}
          renderItem={({ item }) => (
            <ListRow
              left={<IconBadge icon={item.icon} color={item.color} />}
              title={item.title}
              subtitle={item.subtitle}
              right={item.right ? <ThemedText variant="caption">{item.right}</ThemedText> : undefined}
              onPress={() => onPick(item.id)}
            />
          )}
        />
      </View>
    </Modal>
  );
}
