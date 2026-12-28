import { useI18n } from '../../context/I18nContext';
import type { usePdfJob } from '../../hooks/usePdfJob';
import ProgressBar from './ProgressBar';

export default function JobStatus({ job }: { job: ReturnType<typeof usePdfJob> }) {
  const { t } = useI18n();
  if (job.busy) return <ProgressBar value={job.progress!} onCancel={job.cancel} />;
  if (!job.error) return null;
  return (
    <p role="alert" className="rounded-md border border-accent p-3">
      {job.error.file && <strong>{job.error.file}: </strong>}
      {t(job.error.encrypted ? 'error.encrypted' : 'error.read')}
    </p>
  );
}
