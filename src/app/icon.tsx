import { ImageResponse } from 'next/og';

export const size = { width: 192, height: 192 };
export const contentType = 'image/png';

export default function Icon() {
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
          border: '8px solid #C89B54',
          boxSizing: 'border-box',
        }}
      >
        <div
          style={{
            width: 142,
            height: 142,
            borderRadius: '50%',
            backgroundColor: '#8B2323',
            border: '4px solid #F5EEDD',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#F5EEDD',
            fontFamily: 'serif',
          }}
        >
          <div style={{ fontSize: 44, fontWeight: 700, letterSpacing: '0.04em', lineHeight: 1 }}>
            DAK
          </div>
          <div style={{ fontSize: 13, letterSpacing: '0.14em', marginTop: 6 }}>BAKSHO</div>
        </div>
      </div>
    ),
    { ...size }
  );
}
