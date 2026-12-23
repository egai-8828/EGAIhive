import type { Metadata } from 'next';
import { Storefront } from '@/components/Storefront';

export const metadata: Metadata = {
  title: 'متجر أحمد | EGAI.SHOP',
  description: 'تصفح منتجات متجر أحمد واطلب بسهولة.',
};

export default function StorePage() {
  return <Storefront />;
}
