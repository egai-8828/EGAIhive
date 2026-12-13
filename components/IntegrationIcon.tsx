import React from 'react';
import {
  Mail,
  Calendar,
  HardDrive,
  Briefcase,
  Hash,
  FileText,
} from 'lucide-react';
import { IntegrationProvider } from '@/lib/domain';

export function IntegrationIcon({
  provider,
  className = 'h-5 w-5',
}: {
  provider: IntegrationProvider;
  className?: string;
}) {
  switch (provider) {
    case 'gmail':
      return <Mail className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'google_calendar':
      return <Calendar className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'google_drive':
      return <HardDrive className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'microsoft_outlook':
      return <Briefcase className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'slack':
      return <Hash className={className} strokeWidth={1.75} aria-hidden="true" />;
    case 'notion':
      return <FileText className={className} strokeWidth={1.75} aria-hidden="true" />;
  }
}
