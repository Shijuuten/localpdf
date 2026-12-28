import Workspace from '../../components/common/Workspace';
import { useState } from 'react';
import Dropzone from '../../components/common/Dropzone';
import JobStatus from '../../components/common/JobStatus';
import { useI18n } from '../../context/I18nContext';
import { usePdfJob } from '../../hooks/usePdfJob';
import { downloadBlob } from '../../utils/memory';
import { parseRanges } from '../../utils/pageRanges';

const modes = ['extract', 'ranges', 'each'] as const;

export default function SplitPdf() {
  const { t } = useI18n();
  const job = usePdfJob();
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState(0);
  const [mode, setMode] = useState<(typeof modes)[number]>('extract');
  const [input, setInput] = useState('');

  const groups = mode === 'each'
    ? Array.from({ length: pages }, (_, i) => [i])
    : parseRanges(input, pages);

  const pick = async ([next]: File[]) => {
    setFile(next);
    setPages(0);
    setInput('');
    setPages((await job.run({ type: 'count', file: next })) as number);
  };
  const split = async () => {
    const zip = mode !== 'extract';
    const result = await job.run({ type: 'split', file: file!, groups: groups!, zip });
    const base = file!.name.replace(/\.pdf$/i, '');
    downloadBlob(result as Blob, zip ? `${base}_split.zip` : `${base}_extract.pdf`);
  };

  return (
    <Workspace title={t('tool.split-pdf.name')}
      settings={<>
      {file && pages > 0 && (
        <>
          <p className="break-all">{file.name} (<span className="font-mono tabular-nums">{pages}</span> {t('split.pages')})</p>
          <fieldset className="space-y-1" disabled={job.busy}>
            {modes.map((m) => (
              <label key={m} className="flex gap-2">
                <input type="radio" name="mode" className="accent-accent" checked={mode === m} onChange={() => setMode(m)} />
                {t(`split.${m}`)}
              </label>
            ))}
          </fieldset>
          {mode !== 'each' && (
            <label className="block">
              {t('split.input')}
              <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="1-3, 5" disabled={job.busy}
                className="field mt-1 font-mono tabular-nums" />
            </label>
          )}
          {input && !groups && <p role="alert">{t('split.invalid')} 1–{pages}.</p>}
        </>
      )}
      </>}
      action={<button className="btn-primary"
        disabled={!pages || !groups || job.busy} onClick={split}>{t('split.action')}</button>}>
      <Dropzone accept="application/pdf,.pdf" onFiles={pick} />
      <JobStatus job={job} />
      
    </Workspace>
  );
}
