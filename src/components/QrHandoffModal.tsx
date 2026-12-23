import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Clipboard from 'expo-clipboard';
import { Camera, Check, Copy, X } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { decodeQrPayloadToRound, encodeRoundToQrPayload } from '../engine/qrHandoff';
import { Colors, formatRelativeScore, formatShortDate } from '../theme/colors';
import { Fonts } from '../theme/typography';
import { League, Round } from '../types/models';
import { successHaptic } from '../utils/haptics';
import { QrCodeSvg } from './QrCodeSvg';

interface QrHandoffModalProps {
  visible: boolean;
  mode: 'share' | 'scan';
  round?: Round;
  leagues: League[];
  existingRounds: Round[];
  onClose: () => void;
  onImportRound?: (round: Round, leagueId?: string) => void;
}

export const QrHandoffModal: React.FC<QrHandoffModalProps> = ({
  visible,
  mode,
  round,
  leagues,
  existingRounds,
  onClose,
  onImportRound,
}) => {
  const [pasteInput, setPasteInput] = useState('');
  const [decoded, setDecoded] = useState<{ round: Round; isDuplicate: boolean } | null>(null);
  const [selectedLeagueId, setSelectedLeagueId] = useState<string | undefined>(undefined);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [useCamera, setUseCamera] = useState(Platform.OS !== 'web');
  const [permission, requestPermission] = useCameraPermissions();

  const qrPayload = useMemo(
    () => (mode === 'share' && round ? encodeRoundToQrPayload(round) : ''),
    [mode, round]
  );

  const handleCopyPayload = async () => {
    try {
      await Clipboard.setStringAsync(qrPayload);
      successHaptic();
      setMessage('Copied OF1 scorecard code to clipboard.');
    } catch {
      setError('Clipboard copy unavailable.');
    }
  };

  const handleDecode = (raw: string) => {
    setError('');
    setMessage('');
    const result = decodeQrPayloadToRound(raw, existingRounds);
    if (!result.ok) {
      setDecoded(null);
      setError(result.error);
      return;
    }
    setDecoded({ round: result.round, isDuplicate: result.isDuplicate });
    const matchLeague = result.round.leagueName
      ? leagues.find(
          (l) => l.name.toLowerCase() === result.round.leagueName!.toLowerCase()
        )
      : undefined;
    setSelectedLeagueId(matchLeague?.id);
    setUseCamera(false);
    successHaptic();
  };

  const handleConfirmImport = () => {
    if (!decoded || !onImportRound) return;
    onImportRound(decoded.round, selectedLeagueId);
    successHaptic();
    setDecoded(null);
    setPasteInput('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {mode === 'share' ? 'QR SCORECARD HANDOFF' : 'SCAN / IMPORT QR'}
            </Text>
            <Pressable
              onPress={() => {
                setDecoded(null);
                setError('');
                setMessage('');
                onClose();
              }}
              style={styles.closeBtn}
            >
              <X size={20} color={Colors.ink} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {mode === 'share' && round ? (
              <>
                <Text style={styles.subText}>
                  Have your cardmate scan this QR code or paste the OF1 code into uFree
                  (History -&gt; QR or Clubs &amp; Leagues -&gt; Scan QR).
                </Text>
                <QrCodeSvg value={qrPayload} size={220} />
                <Text style={styles.payloadMeta}>
                  {round.courseName.toUpperCase()} · {round.players.length}P ·{' '}
                  {qrPayload.length} BYTES
                </Text>
                <Pressable onPress={handleCopyPayload} style={styles.primaryBtn}>
                  <Copy size={15} color={Colors.surface} />
                  <Text style={styles.primaryBtnText}>COPY OF1 CODE</Text>
                </Pressable>
                {message ? <Text style={styles.okMsg}>{message}</Text> : null}
                {error ? <Text style={styles.errMsg}>{error}</Text> : null}
              </>
            ) : (
              <>
                {Platform.OS !== 'web' && (
                  <View style={styles.modeToggle}>
                    <Pressable
                      onPress={async () => {
                        if (!permission?.granted) {
                          await requestPermission();
                        }
                        setUseCamera(true);
                      }}
                      style={[styles.toggleBtn, useCamera && styles.toggleBtnActive]}
                    >
                      <Camera size={13} color={useCamera ? Colors.surface : Colors.ink} />
                      <Text style={[styles.toggleText, useCamera && { color: Colors.surface }]}>
                        CAMERA
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setUseCamera(false)}
                      style={[styles.toggleBtn, !useCamera && styles.toggleBtnActive]}
                    >
                      <Text style={[styles.toggleText, !useCamera && { color: Colors.surface }]}>
                        PASTE CODE
                      </Text>
                    </Pressable>
                  </View>
                )}

                {useCamera && Platform.OS !== 'web' && permission?.granted && !decoded ? (
                  <View style={styles.cameraWrap}>
                    <CameraView
                      style={StyleSheet.absoluteFill}
                      barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                      onBarcodeScanned={({ data }) => {
                        if (data && data.startsWith('OF1:')) {
                          handleDecode(data);
                        }
                      }}
                    />
                  </View>
                ) : (
                  <View style={styles.pasteWrap}>
                    <Text style={styles.label}>PASTE OF1 SCORECARD CODE</Text>
                    <TextInput
                      style={styles.pasteInput}
                      multiline
                      placeholder='OF1:{"v":1,"c":"..."}'
                      placeholderTextColor={Colors.textMuted}
                      value={pasteInput}
                      onChangeText={setPasteInput}
                    />
                    <Pressable
                      onPress={() => handleDecode(pasteInput)}
                      style={styles.primaryBtn}
                    >
                      <Text style={styles.primaryBtnText}>DECODE SCORECARD</Text>
                    </Pressable>
                  </View>
                )}

                {error ? <Text style={styles.errMsg}>{error}</Text> : null}

                {decoded && (
                  <View style={styles.previewCard}>
                    <Text style={styles.previewEyebrow}>
                      {decoded.isDuplicate ? 'ALREADY IN HISTORY' : 'READY TO SAVE'}
                    </Text>
                    <Text style={styles.previewCourse}>{decoded.round.courseName}</Text>
                    <Text style={styles.previewMeta}>
                      {decoded.round.layoutName.toUpperCase()} ·{' '}
                      {formatShortDate(decoded.round.startedAt).toUpperCase()}
                    </Text>
                    {decoded.round.players.map((p) => (
                      <View key={p.playerName} style={styles.previewPlayerRow}>
                        <Text style={styles.pName}>{p.playerName}</Text>
                        <Text style={styles.pScore}>
                          {p.totalStrokes} ({formatRelativeScore(p.relativeScore)})
                        </Text>
                      </View>
                    ))}

                    {leagues.length > 0 && (
                      <View style={styles.leaguePick}>
                        <Text style={styles.label}>ASSIGN TO LEAGUE (OPTIONAL)</Text>
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.leagueRow}>
                          <Pressable
                            onPress={() => setSelectedLeagueId(undefined)}
                            style={[
                              styles.lChip,
                              selectedLeagueId === undefined && styles.lChipActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.lChipText,
                                selectedLeagueId === undefined && { color: Colors.surface },
                              ]}
                            >
                              NONE
                            </Text>
                          </Pressable>
                          {leagues.map((l) => {
                            const active = selectedLeagueId === l.id;
                            return (
                              <Pressable
                                key={l.id}
                                onPress={() => setSelectedLeagueId(l.id)}
                                style={[styles.lChip, active && styles.lChipActive]}
                              >
                                <Text
                                  style={[styles.lChipText, active && { color: Colors.surface }]}
                                >
                                  {l.name.toUpperCase()}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      </View>
                    )}

                    <Pressable onPress={handleConfirmImport} style={styles.confirmBtn}>
                      <Check size={15} color={Colors.surface} />
                      <Text style={styles.primaryBtnText}>
                        {decoded.isDuplicate ? 'IMPORT COPY ANYWAY' : 'SAVE TO HISTORY'}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(23,28,23,0.48)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderTopWidth: 2,
    borderLeftWidth: 1.5,
    borderRightWidth: 1.5,
    borderColor: Colors.ink,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: Colors.bg,
    borderBottomWidth: 1.5,
    borderBottomColor: Colors.ink,
  },
  title: {
    fontFamily: Fonts.displayBlack,
    color: Colors.ink,
    fontSize: 22,
    letterSpacing: 0.6,
  },
  closeBtn: {
    padding: 4,
  },
  body: {
    padding: 18,
    gap: 12,
  },
  subText: {
    fontFamily: Fonts.sans,
    color: Colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
  },
  payloadMeta: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
    textAlign: 'center',
    letterSpacing: 0.5,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: Colors.accent,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3.5,
    paddingVertical: 13,
    borderRadius: 0,
  },
  primaryBtnText: {
    fontFamily: Fonts.monoBold,
    color: Colors.surface,
    fontSize: 12,
    letterSpacing: 0.7,
  },
  okMsg: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 11,
    textAlign: 'center',
  },
  errMsg: {
    fontFamily: Fonts.sansBold,
    color: Colors.danger,
    fontSize: 12,
    textAlign: 'center',
  },
  modeToggle: {
    flexDirection: 'row',
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
  },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    backgroundColor: Colors.bg,
  },
  toggleBtnActive: {
    backgroundColor: Colors.ink,
  },
  toggleText: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 10,
  },
  cameraWrap: {
    height: 240,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderRadius: 0,
    overflow: 'hidden',
    backgroundColor: Colors.ink,
  },
  pasteWrap: {
    gap: 9,
  },
  label: {
    fontFamily: Fonts.monoBold,
    color: Colors.textMuted,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  pasteInput: {
    fontFamily: Fonts.mono,
    backgroundColor: Colors.bg,
    borderWidth: 1.25,
    borderColor: Colors.border,
    borderRadius: 0,
    color: Colors.ink,
    padding: 11,
    minHeight: 110,
    textAlignVertical: 'top',
    fontSize: 11,
  },
  previewCard: {
    backgroundColor: Colors.bg,
    borderWidth: 1.5,
    borderColor: Colors.pine,
    borderRadius: 0,
    padding: 13,
    gap: 8,
  },
  previewEyebrow: {
    fontFamily: Fonts.monoBold,
    color: Colors.pine,
    fontSize: 10,
    letterSpacing: 0.7,
  },
  previewCourse: {
    fontFamily: Fonts.displayBold,
    color: Colors.ink,
    fontSize: 22,
  },
  previewMeta: {
    fontFamily: Fonts.mono,
    color: Colors.textSecondary,
    fontSize: 10,
  },
  previewPlayerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  pName: {
    fontFamily: Fonts.sansBold,
    color: Colors.ink,
    fontSize: 13,
  },
  pScore: {
    fontFamily: Fonts.monoBold,
    color: Colors.ink,
    fontSize: 12,
  },
  leaguePick: {
    gap: 6,
    marginTop: 4,
  },
  leagueRow: {
    gap: 6,
  },
  lChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 0,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  lChipActive: {
    backgroundColor: Colors.pine,
    borderColor: Colors.ink,
  },
  lChipText: {
    fontFamily: Fonts.monoBold,
    fontSize: 9,
    color: Colors.ink,
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.pine,
    borderWidth: 1.5,
    borderColor: Colors.ink,
    borderBottomWidth: 3,
    paddingVertical: 12,
    borderRadius: 0,
    marginTop: 4,
  },
});
