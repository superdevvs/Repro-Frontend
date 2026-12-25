import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { root } from './studioApi';

export function MobileSocialBack({ title, to = root }: { title: string; to?: string }) {
  return (
    <div className="sg-mobile-heading">
      <Link to={to} aria-label="Back to Social Studio">
        <ChevronLeft />
      </Link>
      <h1>{title}</h1>
    </div>
  );
}
