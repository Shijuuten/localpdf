import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import Layout from './components/layout/Layout';
import Home from './pages/Home';

const MergePdf = lazy(() => import('./tools/merge-pdf'));
const SplitPdf = lazy(() => import('./tools/split-pdf'));
const OrganizePdf = lazy(() => import('./tools/organize-pdf'));
const ImagesToPdf = lazy(() => import('./tools/images-to-pdf'));
const PdfToImages = lazy(() => import('./tools/pdf-to-images'));
const CompressImage = lazy(() => import('./tools/compress-image'));
const CompressPdf = lazy(() => import('./tools/compress-pdf'));
const WatermarkPdf = lazy(() => import('./tools/watermark-pdf'));
const PageNumbers = lazy(() => import('./tools/page-numbers'));
const SignPdf = lazy(() => import('./tools/sign-pdf'));
const ProtectUnlock = lazy(() => import('./tools/protect-unlock'));
const OcrPdf = lazy(() => import('./tools/ocr-pdf'));
const OfficeConvert = lazy(() => import('./tools/office-convert'));
const Privacy = lazy(() => import('./pages/Privacy'));
const ToolPage = lazy(() => import('./pages/ToolPage'));

export default function App() {
  return (
    <Suspense fallback={null}>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="privacy" element={<Privacy />} />
          <Route path="tools/merge-pdf" element={<MergePdf />} />
          <Route path="tools/split-pdf" element={<SplitPdf />} />
          <Route path="tools/organize-pdf" element={<OrganizePdf />} />
          <Route path="tools/images-to-pdf" element={<ImagesToPdf />} />
          <Route path="tools/pdf-to-images" element={<PdfToImages />} />
          <Route path="tools/compress-image" element={<CompressImage />} />
          <Route path="tools/compress-pdf" element={<CompressPdf />} />
          <Route path="tools/watermark-pdf" element={<WatermarkPdf />} />
          <Route path="tools/page-numbers" element={<PageNumbers />} />
          <Route path="tools/sign-pdf" element={<SignPdf />} />
          <Route path="tools/protect-unlock-pdf" element={<ProtectUnlock />} />
          <Route path="tools/ocr-pdf" element={<OcrPdf />} />
          <Route path="tools/office-convert" element={<OfficeConvert />} />
          <Route path="tools/:id" element={<ToolPage />} />
          <Route path="*" element={<Home />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
