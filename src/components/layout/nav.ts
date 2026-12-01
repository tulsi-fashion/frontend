import {
  LayoutDashboard, Package, Barcode, ShoppingCart, CreditCard, Users, TrendingUp, Settings,
  Tags, Ruler, FileText, Truck, Wallet,
} from 'lucide-react';

export interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  keywords?: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

/** Single source of truth for sidebar, mobile drawer and header quick-jump. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Overview',
    items: [{ href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, keywords: 'home overview analytics' }],
  },
  {
    label: 'Sales',
    items: [
      { href: '/billing', label: 'New Bill', icon: ShoppingCart, keywords: 'pos checkout invoice sell cart' },
      { href: '/bills', label: 'Bill History', icon: FileText, keywords: 'invoices sales history' },
      { href: '/partial-payments', label: 'Partial Payments', icon: CreditCard, keywords: 'credit due balance udhar' },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { href: '/products', label: 'Products & Stock', icon: Package, keywords: 'items inventory stock' },
      { href: '/categories', label: 'Categories', icon: Tags, keywords: 'master' },
      { href: '/sizes', label: 'Sizes', icon: Ruler, keywords: 'master' },
      { href: '/barcodes', label: 'Barcodes & Labels', icon: Barcode, keywords: 'print labels qr' },
    ],
  },
  {
    label: 'Contacts',
    items: [
      { href: '/customers', label: 'Customers', icon: Users, keywords: 'clients buyers' },
      { href: '/vendors', label: 'Vendors', icon: Truck, keywords: 'suppliers purchase' },
    ],
  },
  {
    label: 'Finance',
    items: [
      { href: '/expenses', label: 'Expenses', icon: Wallet, keywords: 'spend cost' },
      { href: '/reports', label: 'Reports', icon: TrendingUp, keywords: 'profit gst sales report' },
    ],
  },
  {
    label: 'System',
    items: [{ href: '/settings', label: 'Settings', icon: Settings, keywords: 'shop branding profile' }],
  },
];

// sidebar order (same as the original app)
const ORDER = [
  '/dashboard', '/products', '/categories', '/sizes', '/barcodes', '/billing', '/bills',
  '/partial-payments', '/customers', '/vendors', '/expenses', '/reports', '/settings',
];
const ALL = NAV_GROUPS.flatMap(g => g.items);
export const NAV_ITEMS: NavItem[] = ORDER.map(h => ALL.find(i => i.href === h)!).filter(Boolean);

export const isActive = (pathname: string, href: string) => pathname === href || pathname.startsWith(href + '/');
