import { WebModalFrame } from '@/components';
import { Import1MoneyFlow } from '@/features/import1money/Import1MoneyFlow';
import { t } from '@/i18n';

/** «Данные» → «Импорт из 1Money». On a wide web window it opens as a window over the page. */
export default function Import1MoneyScreen() {
  return (
    <WebModalFrame title={t.import1m.title} width={560}>
      <Import1MoneyFlow />
    </WebModalFrame>
  );
}
