import { Droplet, FileImage, FileOutput, Files, Hash, Image, Images, LayoutGrid, Lock, PenLine, Scissors, ScanText, Shrink } from 'lucide-react';

export type Category = 'pdf' | 'image' | 'convert' | 'security';

export const tools = [
  { id: 'merge-pdf', group: 'core', category: 'pdf', icon: Files },
  { id: 'split-pdf', group: 'core', category: 'pdf', icon: Scissors },
  { id: 'organize-pdf', group: 'core', category: 'pdf', icon: LayoutGrid },
  { id: 'images-to-pdf', group: 'convert', category: 'convert', icon: Images },
  { id: 'pdf-to-images', group: 'convert', category: 'convert', icon: FileImage },
  { id: 'compress-image', group: 'optimize', category: 'image', icon: Image },
  { id: 'compress-pdf', group: 'optimize', category: 'pdf', icon: Shrink },
  { id: 'watermark-pdf', group: 'edit', category: 'pdf', icon: Droplet },
  { id: 'page-numbers', group: 'edit', category: 'pdf', icon: Hash },
  { id: 'sign-pdf', group: 'edit', category: 'security', icon: PenLine },
  { id: 'protect-unlock-pdf', group: 'security', category: 'security', icon: Lock },
  { id: 'ocr-pdf', group: 'convert', category: 'convert', icon: ScanText },
  { id: 'office-convert', group: 'convert', category: 'convert', icon: FileOutput },
] as const;

// Full class names so Tailwind can find them.
export const tints = {
  core: 'bg-[#FFF1EB] text-[#C2410C] dark:bg-[#FB923C]/15 dark:text-[#FB923C]',
  optimize: 'bg-[#ECFDF3] text-[#15803D] dark:bg-[#4ADE80]/15 dark:text-[#4ADE80]',
  convert: 'bg-[#EFF6FF] text-[#1D4ED8] dark:bg-[#60A5FA]/15 dark:text-[#60A5FA]',
  edit: 'bg-[#FFFBEB] text-[#B45309] dark:bg-[#FBBF24]/15 dark:text-[#FBBF24]',
  security: 'bg-[#F1F5F9] text-[#334155] dark:bg-[#94A3B8]/15 dark:text-[#94A3B8]',
} as const;
