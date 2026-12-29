import React from 'react';

export default function SealedLinkLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <div className="sealed-standalone-root">{children}</div>;
}
