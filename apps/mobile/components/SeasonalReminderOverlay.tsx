import { useEffect, useRef } from "react"
import { Animated, Easing, Modal, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

export function SeasonalReminderOverlay({ message, onDismiss }: { message: string; onDismiss: () => void }) {
  const opacity = useRef(new Animated.Value(0)).current
  const hint = useRef(new Animated.Value(0)).current
  const closing = useRef(false)
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 800, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(hint, { toValue: 1, duration: 500, useNativeDriver: true }),
      ]),
    ])
    animation.start()
    return () => animation.stop()
  }, [opacity, hint])

  function dismiss() {
    if (closing.current) return
    closing.current = true
    Animated.timing(opacity, { toValue: 0, duration: 500, easing: Easing.inOut(Easing.quad), useNativeDriver: true })
      .start(({ finished }) => { if (finished) onDismiss() })
  }

  return (
    <Modal transparent animationType="none" visible onRequestClose={dismiss} statusBarTranslucent navigationBarTranslucent>
      <Animated.View style={[styles.surface, { opacity, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }]}>
        <Pressable style={styles.outer} onPress={dismiss} accessible={false}>
          <View style={styles.center}>
            <ScrollView style={{ maxHeight: Math.max(100, height - insets.top - insets.bottom - 160) }}
              contentContainerStyle={styles.scroll} showsVerticalScrollIndicator>
              <Pressable onPress={dismiss} accessible accessibilityRole="button" accessibilityLabel={message + ". Tap to enter your portal"}>
                <Text style={styles.message}>{message}</Text>
              </Pressable>
            </ScrollView>
            <Animated.View style={{ opacity: hint }}>
              <Pressable onPress={dismiss} accessibilityRole="button" hitSlop={16}>
                <Text style={styles.hint}>tap to enter your portal</Text>
              </Pressable>
            </Animated.View>
          </View>
        </Pressable>
      </Animated.View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  surface: { flex: 1, backgroundColor: "#0a1410", paddingHorizontal: 32 },
  outer: { flex: 1, justifyContent: "center" },
  center: { alignItems: "center", width: "100%", maxWidth: 580, alignSelf: "center", gap: 32 },
  scroll: { flexGrow: 1, justifyContent: "center" },
  message: { color: "#f0f2ec", fontFamily: "AlegreyaSans_400Regular", fontSize: 30, lineHeight: 39, textAlign: "center" },
  hint: { color: "#a5b2a9", fontFamily: "AlegreyaSans_400Regular", fontSize: 13, textAlign: "center" },
})
