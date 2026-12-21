import { ImageResponse } from 'next/og';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#1E1713',
        }}
      >
        <div
          style={{
            width: 136,
            height: 136,
            borderRadius: '50%',
            backgroundColor: '#8B2323',
            border: '4px solid #C89B54',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#F5EEDD',
            fontFamily: 'serif',
          }}
        >
          <div style={{ fontSize: 40, fontWeight: 700, letterSpacing: '0.04em', lineHeight: 1 }}>
            DAK
          </div>
          <div style={{ fontSize: 12, letterSpacing: '0.14em', marginTop: 5 }}>BAKSHO</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
