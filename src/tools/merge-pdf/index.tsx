import Workspace from '../../components/common/Workspace';
import { useState } from 'react';
import Dropzone from '../../components/common/Dropzone';
import FileList, { type QueueItem } from '../../components/common/FileList';
import JobStatus from '../../components/common/JobStatus';
import { useI18n } from '../../context/I18nContext';
import { usePdfJob } from '../../hooks/usePdfJob';
import { downloadBlob } from '../../utils/memory';

export default function MergePdf() {
  const { t } = useI18n();
  const job = usePdfJob();
  const [items, setItems] = useState<QueueItem[]>([]);
  const update = (next: QueueItem[]) => { job.reset(); setItems(next); };
  const merge = async () => {
    const result = await job.run({ type: 'merge', files: items.map((i) => i.file) });
    downloadBlob(result as Blob, 'merged.pdf');
  };
  return (
    <Workspace title={t('tool.merge-pdf.name')}
      action={<button className="btn-primary"
        disabled={items.length < 2 || job.busy} onClick={merge}>{t('merge.action')}</button>}>
      <Dropzone accept="application/pdf,.pdf" multiple
        onFiles={(files) => update([...items, ...files.map((file) => ({ id: crypto.randomUUID(), file }))])} />
      <FileList items={items} onChange={update} />
      <JobStatus job={job} />
      
    </Workspace>
  );
}
