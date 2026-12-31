import {
  Activity,
  Archive,
  FileDown,
  FileImage,
  Files,
  Film,
  IdCard,
  Images,
  LayoutGrid,
  Maximize2,
  Minimize2,
  MonitorDown,
  Music,
  Network,
  RefreshCw,
  ScanLine,
  Scissors,
  Signature,
  SlidersHorizontal,
  Stamp,
  Video,
  type LucideIcon,
  type LucideProps,
} from 'lucide-react'
import type { ToolIconId } from '../../core/registry'

const ICONS: Record<ToolIconId, LucideIcon> = {
  'file-image': FileImage,
  'scan-line': ScanLine,
  files: Files,
  scissors: Scissors,
  minimize: Minimize2,
  images: Images,
  'refresh-cw': RefreshCw,
  video: Video,
  archive: Archive,
  'maximize-2': Maximize2,
  film: Film,
  activity: Activity,
  sliders: SlidersHorizontal,
  network: Network,
  'file-down': FileDown,
  signature: Signature,
  stamp: Stamp,
  'id-card': IdCard,
  music: Music,
  'monitor-down': MonitorDown,
  'layout-grid': LayoutGrid,
}

/** The icon of a tool, by the id in its registry entry. Always next to the tool's name. */
export function ToolIcon({ id, ...props }: { id: ToolIconId } & Omit<LucideProps, 'id'>) {
  const Icon = ICONS[id]
  return <Icon strokeWidth={1.6} aria-hidden="true" {...props} />
}
