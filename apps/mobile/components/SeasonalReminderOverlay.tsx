import { useEffect, useRef } from "react"
import { Animated, BackHandler, Easing, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native"
import { useSafeAreaInsets } from "react-native-safe-area-context"

export function SeasonalReminderOverlay({ message, active, onDismiss }: { message: string; active: boolean; onDismiss: () => void }) {
  const surfaceOpacity = useRef(new Animated.Value(1)).current
  const messageOpacity = useRef(new Animated.Value(0)).current
  const hint = useRef(new Animated.Value(0)).current
  const closing = useRef(false)
  const insets = useSafeAreaInsets()
  const { height } = useWindowDimensions()

  useEffect(() => {
    if (!active) return
    const animation = Animated.parallel([
      Animated.timing(messageOpacity, { toValue: 1, duration: 800, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(hint, { toValue: 1, duration: 500, useNativeDriver: true }),
      ]),
    ])
    animation.start()
    return () => animation.stop()
  }, [active, messageOpacity, hint])

  function dismiss() {
    if (!active || closing.current) return
    closing.current = true
    Animated.timing(surfaceOpacity, { toValue: 0, duration: 500, easing: Easing.inOut(Easing.quad), useNativeDriver: true })
      .start(({ finished }) => { if (finished) onDismiss() })
  }

  useEffect(() => {
    if (!active) return
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      dismiss()
      return true
    })
    return () => subscription.remove()
  }, [active, onDismiss, surfaceOpacity])

  return (
    <Animated.View
      accessibilityViewIsModal={active}
      importantForAccessibility={active ? "yes" : "no-hide-descendants"}
      style={[styles.surface, { opacity: surfaceOpacity, paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 }]}
    >
      <Pressable style={styles.outer} onPress={dismiss} accessible={false}>
        <View style={styles.center}>
          <ScrollView
            style={[styles.messageScroll, { maxHeight: Math.max(60, height - insets.top - insets.bottom - 160) }]}
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator
          >
            <Animated.View style={{ opacity: messageOpacity }}>
              <Pressable onPress={dismiss} accessible accessibilityRole="button" accessibilityLabel={message + ". Tap to enter your portal"}>
                <Text style={styles.message}>{message}</Text>
              </Pressable>
            </Animated.View>
          </ScrollView>
          <Animated.View style={{ opacity: hint }}>
            <Pressable onPress={dismiss} accessibilityRole="button" hitSlop={16}>
              <Text style={styles.hint}>tap to enter your portal</Text>
            </Pressable>
          </Animated.View>
        </View>
      </Pressable>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  // Paint underneath the existing intro (zIndex 1000), above the portal.
  surface: { ...StyleSheet.absoluteFillObject, zIndex: 999, backgroundColor: "#1B361D", paddingHorizontal: 32 },
  outer: { flex: 1, justifyContent: "center" },
  center: { alignItems: "center", width: "100%", maxWidth: 580, alignSelf: "center", gap: 32 },
  messageScroll: { flexGrow: 0, flexShrink: 1, alignSelf: "stretch" },
  scroll: { flexGrow: 0, justifyContent: "center" },
  message: { color: "#f0f2ec", fontFamily: "AlegreyaSans_400Regular", fontSize: 30, lineHeight: 39, textAlign: "center" },
  hint: { color: "#a5b2a9", fontFamily: "AlegreyaSans_400Regular", fontSize: 15, textAlign: "center" },
})
