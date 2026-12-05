import { cx } from '../lib/utils';

interface IconProps {
  name: string;
  className?: string;
  filled?: boolean;
}

export default function Icon({ name, className, filled = false }: IconProps) {
  return (
    <span
      aria-hidden="true"
      className={cx('material-symbols-outlined select-none text-[20px]', className)}
      style={filled ? { fontVariationSettings: "'FILL' 1, 'wght' 400, 'GRAD' 0, 'opsz' 20" } : undefined}
    >
      {name}
    </span>
  );
}
