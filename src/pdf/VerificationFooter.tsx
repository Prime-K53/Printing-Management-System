import React from 'react';
import { View, Text, Image, Svg, Path } from '@react-pdf/renderer';
import { monoText, monoFill, monoLine, monoInk } from './pdfPrintMode.ts';
import type { PrimeColorMode } from './pdfPrintMode.ts';
import { formatDocumentFingerprint } from './documentIdentity.ts';
import { resolvePdfQrCodeSource } from './companyAssetUtils';

export interface VerificationFooterBoxProps {
  companyName: string;
  companyPhone?: string;
  documentHash?: string | null;
  qrDataUrl?: string;
  fontScale?: number;
  colorMode?: PrimeColorMode;
  unverifiableDraft?: boolean;
}

/**
 * Compact verification footer: bordered box with a green left accent,
 * issued-by/contact/fingerprint row on the left and the verification QR
 * (full signed verify URL, black on white, quiet zone intact) on the right.
 * The fingerprint is derived from the real document hash with the same
 * checksum the public verify page shows (first 8 chars, grouped 4·4).
 */
export const VerificationFooterBox = ({
  companyName,
  companyPhone,
  documentHash,
  qrDataUrl,
  fontScale = 1,
  colorMode = 'brand',
  unverifiableDraft = false,
}: VerificationFooterBoxProps) => {
  const mode: PrimeColorMode = colorMode ?? 'brand';
  const accent = unverifiableDraft ? '#b45309' : '#1f7a55';
  const dividerColor = monoLine(mode, '#d9e3dc');
  const issuedBy = String(companyName || '').trim() || 'Prime Printing';
  const phoneDisplay = companyPhone?.trim()
    ? companyPhone.trim().replace(/ /g, '\u00A0')
    : '—';
  const hash = String(documentHash || '').trim();
  const fingerprint = hash ? formatDocumentFingerprint(hash, 'verified') : '—';
  const qrSource = resolvePdfQrCodeSource(String(qrDataUrl || '').trim());
  const fs = fontScale;

  const metaColumn = (label: string, value: string, flex: number, mono = false) => (
    <View style={{ flex }}>
      <Text style={{ fontSize: 11 * fs, color: monoText(mode, '#6b7c73') }}>{label}</Text>
      <Text
        style={{
          fontSize: (mono ? 12 : 13) * fs,
          fontWeight: 500,
          color: monoText(mode, '#1c2b24'),
          marginTop: 2,
          // Built-in PDF monospace: always available in every render path.
          ...(mono ? { fontFamily: 'Courier' } : {}),
        }}
      >
        {value}
      </Text>
    </View>
  );

  return (
    <View
      wrap={false}
      style={{
        flexDirection: 'row',
        gap: 20,
        borderTopWidth: 0.5,
        borderRightWidth: 0.5,
        borderBottomWidth: 0.5,
        borderColor: dividerColor,
        borderLeftWidth: 3,
        borderLeftColor: monoInk(mode, accent),
        borderTopRightRadius: 12,
        borderBottomRightRadius: 12,
        backgroundColor: monoFill(mode, '#f7faf8'),
        paddingHorizontal: 20,
        paddingVertical: 16,
      }}
    >
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Svg width={20} height={20} viewBox="0 0 24 24">
            <Path
              d="M12 2 L20 5 V11 C20 16.5 16.5 20.8 12 22 C7.5 20.8 4 16.5 4 11 V5 Z"
              fill={monoInk(mode, accent)}
            />
            <Path
              d="M8.5 12.2 L11 14.7 L15.8 9.3"
              stroke="#ffffff"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
          <Text
            style={{
              fontSize: 13 * fs,
              fontWeight: 500,
              color: monoText(mode, accent),
            }}
          >
            {unverifiableDraft
              ? 'Offline draft — not machine-verifiable'
              : 'Digitally generated and verifiable online'}
          </Text>
        </View>
        <Text
          style={{
            fontSize: 13 * fs,
            color: monoText(mode, '#33463d'),
            marginTop: 4,
          }}
        >
          {unverifiableDraft
            ? 'Unregistered offline draft preview. It has not been issued a persistent verification token.'
            : `Official ${issuedBy} document. Valid without a handwritten signature.`}
        </Text>
        <View
          style={{
            height: 0.5,
            backgroundColor: dividerColor,
            marginVertical: 10,
          }}
        />
        <View style={{ flexDirection: 'row', gap: 16 }}>
          {metaColumn('Issued by', issuedBy, 1)}
          {metaColumn('Contact', phoneDisplay, 1.3)}
          {metaColumn('Fingerprint', fingerprint, 0.9, true)}
        </View>
      </View>

      <View
        style={{
          borderLeftWidth: 0.5,
          borderColor: dividerColor,
          alignSelf: 'stretch',
        }}
      />

      <View style={{ width: 120, alignItems: 'center' }}>
        {qrSource ? (
          <Image src={qrSource} style={{ width: 92, height: 92 }} />
        ) : (
          <View
            style={{
              width: 92,
              height: 92,
              backgroundColor: monoFill(mode, '#f1f5f9'),
            }}
          />
        )}
        <Text
          style={{
            fontSize: 13 * fs,
            fontWeight: 500,
            color: monoText(mode, '#1c2b24'),
            marginTop: 6,
            textAlign: 'center',
          }}
        >
          Scan to verify
        </Text>
      </View>
    </View>
  );
};
