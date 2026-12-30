import React from 'react';
import '@/app/styles/sealed-viewer.css';

export default function SealedLinkLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="sealed-standalone-root">{children}</div>;
}
