import Workspace from '../../components/common/Workspace';
import { useState } from 'react';
import Dropzone from '../../components/common/Dropzone';
import FileList, { type QueueItem } from '../../components/common/FileList';
import JobStatus from '../../components/common/JobStatus';
import { useI18n } from '../../context/I18nContext';
import { usePdfJob } from '../../hooks/usePdfJob';
import { downloadBlob } from '../../utils/memory';
import type { ImageOptions } from '../../workers/pdf.worker';


export default function ImagesToPdf() {
  const { t } = useI18n();
  const job = usePdfJob();
  const [items, setItems] = useState<QueueItem[]>([]);
  const [options, setOptions] = useState<ImageOptions>({ size: 'a4', orientation: 'auto', margin: 24 });
  const update = (next: QueueItem[]) => { job.reset(); setItems(next); };
  const set = (patch: Partial<ImageOptions>) => setOptions({ ...options, ...patch });

  const convert = async () => {
    const result = await job.run({ type: 'images', files: items.map((i) => i.file), options });
    downloadBlob(result as Blob, 'images.pdf');
  };

  return (
    <Workspace title={t('tool.images-to-pdf.name')}
      settings={<>
      <fieldset className="space-y-3" disabled={job.busy}>
        <label className="block space-y-1">{t('img.size')}
          <select className="field" value={options.size} onChange={(e) => set({ size: e.target.value as ImageOptions['size'] })}>
            <option value="a4">A4</option>
            <option value="letter">Letter</option>
            <option value="fit">{t('img.fit')}</option>
          </select>
        </label>
        {options.size !== 'fit' && (
          <label className="block space-y-1">{t('img.orientation')}
            <select className="field" value={options.orientation} onChange={(e) => set({ orientation: e.target.value as ImageOptions['orientation'] })}>
              {(['auto', 'portrait', 'landscape'] as const).map((o) => <option key={o} value={o}>{t(`img.${o}`)}</option>)}
            </select>
          </label>
        )}
        <label className="block space-y-1">{t('img.margin')}
          <select className="field" value={options.margin} onChange={(e) => set({ margin: Number(e.target.value) })}>
            <option value={0}>{t('img.none')}</option>
            <option value={24}>{t('img.small')}</option>
            <option value={48}>{t('img.large')}</option>
          </select>
        </label>
      </fieldset>
      </>}
      action={<button className="btn-primary"
        disabled={!items.length || job.busy} onClick={convert}>{t('img.action')}</button>}>
      <Dropzone accept="image/jpeg,image/png,image/webp" multiple
        onFiles={(files) => update([...items, ...files.map((file) => ({ id: crypto.randomUUID(), file }))])} />
      <FileList items={items} onChange={update} />
      <JobStatus job={job} />
      
    </Workspace>
  );
}
