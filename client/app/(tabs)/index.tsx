import React, { useState, useEffect, useCallback, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
  RefreshControl,
  Animated,
  Dimensions,
  Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useTranslation } from "react-i18next";
import { useLanguage } from "@/src/i18n/context/LanguageContext";
import { useTheme } from "@/src/context/ThemeContext";
import { useSelector, useDispatch } from "react-redux";
import { RootState, AppDispatch } from "@/src/store";
import { fetchMeals } from "@/src/store/mealSlice";
import { api } from "@/src/services/api";
import {
  Plus,
  Minus,
  Camera,
  TrendingUp,
  Target,
  Droplets,
  Flame,
  Activity,
  Award,
  Calendar,
  Clock,
  ChevronRight,
  Zap,
  Star,
  Trophy,
  Heart,
  Sparkles,
} from "lucide-react-native";
import LoadingScreen from "@/components/LoadingScreen";
import XPNotification from "@/components/XPNotification";

const { width: screenWidth } = Dimensions.get("window");

interface DailyGoals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fats_g: number;
  fiber_g: number;
  sodium_mg: number;
  sugar_g: number;
  water_ml: number;
}

interface WaterIntake {
  cups_consumed: number;
  milliliters_consumed: number;
}

interface UserStats {
  totalMeals: number;
  todayWaterIntake: number;
  totalAchievements: number;
  best_streak: number;
  current_streak: number;
  totalPoints: number;
  memberSince: string;
  subscriptionType: string;
  questionnaireCompleted: boolean;
  hasActiveMenu: boolean;
}

export default function HomeScreen() {
  const { t } = useTranslation();
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const router = useRouter();
  const dispatch = useDispatch<AppDispatch>();

  // Redux state
  const { user } = useSelector((state: RootState) => state.auth);
  const { meals, isLoading: mealsLoading } = useSelector(
    (state: RootState) => state.meal
  );

  // Local state
  const [dailyGoals, setDailyGoals] = useState<DailyGoals>({
    calories: 2000,
    protein_g: 120,
    carbs_g: 250,
    fats_g: 67,
    fiber_g: 25,
    sodium_mg: 2300,
    sugar_g: 50,
    water_ml: 2500,
  });

  const [waterIntake, setWaterIntake] = useState<WaterIntake>({
    cups_consumed: 0,
    milliliters_consumed: 0,
  });

  const [userStats, setUserStats] = useState<UserStats>({
    totalMeals: 0,
    todayWaterIntake: 0,
    totalAchievements: 0,
    best_streak: 0,
    current_streak: 0,
    totalPoints: 0,
    memberSince: new Date().toISOString(),
    subscriptionType: "free",
    questionnaireCompleted: false,
    hasActiveMenu: false,
  });

  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isUpdatingWater, setIsUpdatingWater] = useState(false);
  const [showXPNotification, setShowXPNotification] = useState(false);
  const [xpNotificationData, setXPNotificationData] = useState({
    xpGained: 0,
    leveledUp: false,
    newLevel: 0,
    newAchievements: [],
  });

  // Animation values
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(50)).current;

  // Refs for preventing rapid requests
  const waterUpdateTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastWaterUpdateRef = useRef<number>(0);
  const pendingWaterUpdateRef = useRef<number | null>(null);

  useEffect(() => {
    loadInitialData();
    startAnimations();
  }, []);

  const startAnimations = () => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 800,
        useNativeDriver: true,
      }),
      Animated.timing(slideAnim, {
        toValue: 0,
        duration: 600,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const loadInitialData = async () => {
    try {
      setIsLoading(true);
      await Promise.all([
        loadDailyGoals(),
        loadWaterIntake(),
        loadUserStats(),
        dispatch(fetchMeals()),
      ]);
    } catch (error) {
      console.error("Error loading initial data:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadDailyGoals = async () => {
    try {
      const response = await api.get("/daily-goals");
      if (response.data.success) {
        setDailyGoals(response.data.data);
      }
    } catch (error) {
      console.error("Error loading daily goals:", error);
    }
  };

  const loadWaterIntake = async () => {
    try {
      const today = new Date().toISOString().split("T")[0];
      const response = await api.get(`/nutrition/water-intake/${today}`);
      if (response.data.success) {
        setWaterIntake(response.data.data);
      }
    } catch (error) {
      console.error("Error loading water intake:", error);
    }
  };

  const loadUserStats = async () => {
    try {
      const response = await api.get("/user/stats");
      if (response.data.success) {
        setUserStats(response.data.data);
      }
    } catch (error) {
      console.error("Error loading user stats:", error);
    }
  };

  // Optimized water intake update with debouncing and race condition prevention
  const updateWaterIntake = useCallback(
    async (increment: number) => {
      // Prevent rapid successive calls
      const now = Date.now();
      if (now - lastWaterUpdateRef.current < 300) {
        console.log("🚫 Preventing rapid water update");
        return;
      }
      lastWaterUpdateRef.current = now;

      // If there's already a pending update, accumulate the increment
      if (pendingWaterUpdateRef.current !== null) {
        pendingWaterUpdateRef.current += increment;
        return;
      }

      // Set the pending increment
      pendingWaterUpdateRef.current = increment;

      // Optimistic update for immediate UI feedback
      const newCups = Math.max(0, Math.min(25, waterIntake.cups_consumed + increment));
      setWaterIntake(prev => ({
        cups_consumed: newCups,
        milliliters_consumed: newCups * 250,
      }));

      // Clear any existing timeout
      if (waterUpdateTimeoutRef.current) {
        clearTimeout(waterUpdateTimeoutRef.current);
      }

      // Debounce the actual API call
      waterUpdateTimeoutRef.current = setTimeout(async () => {
        const finalIncrement = pendingWaterUpdateRef.current;
        pendingWaterUpdateRef.current = null;

        if (finalIncrement === null || finalIncrement === 0) {
          return;
        }

        try {
          setIsUpdatingWater(true);
          console.log("💧 Sending water update with increment:", finalIncrement);

          const response = await api.post("/nutrition/water-intake", {
            increment: finalIncrement,
          });

          if (response.data.success) {
            // Update with server response to ensure consistency
            setWaterIntake(response.data.data);

            // Handle XP and achievements
            if (response.data.xpAwarded > 0) {
              setXPNotificationData({
                xpGained: response.data.xpAwarded,
                leveledUp: response.data.leveledUp || false,
                newLevel: response.data.newLevel || 0,
                newAchievements: response.data.newAchievements || [],
              });
              setShowXPNotification(true);
            }

            console.log("✅ Water intake updated successfully");
          } else {
            throw new Error(response.data.error || "Failed to update water intake");
          }
        } catch (error: any) {
          console.error("💥 Water intake update error:", error);
          
          // Revert optimistic update on error
          await loadWaterIntake();
          
          Alert.alert(
            "Error",
            error.response?.data?.error || 
            error.message || 
            "Failed to update water intake. Please try again."
          );
        } finally {
          setIsUpdatingWater(false);
        }
      }, 500); // 500ms debounce
    },
    [waterIntake.cups_consumed]
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadInitialData();
    setRefreshing(false);
  };

  const calculateTodayNutrition = () => {
    const today = new Date().toISOString().split("T")[0];
    const todayMeals = meals.filter((meal) =>
      meal.created_at.startsWith(today)
    );

    return todayMeals.reduce(
      (acc, meal) => ({
        calories: acc.calories + (meal.calories || 0),
        protein: acc.protein + (meal.protein || 0),
        carbs: acc.carbs + (meal.carbs || 0),
        fat: acc.fat + (meal.fat || 0),
        mealCount: acc.mealCount + 1,
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0, mealCount: 0 }
    );
  };

  const todayNutrition = calculateTodayNutrition();
  const waterProgress = (waterIntake.cups_consumed / 8) * 100;
  const calorieProgress = (todayNutrition.calories / dailyGoals.calories) * 100;

  if (isLoading) {
    return (
      <LoadingScreen
        text={isRTL ? "טוען נתונים..." : "Loading your dashboard..."}
      />
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
        }
      >
        {/* Header */}
        <Animated.View
          style={[
            styles.header,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          <View style={[styles.headerContent, isRTL && styles.headerContentRTL]}>
            <View style={[styles.welcomeSection, isRTL && styles.welcomeSectionRTL]}>
              <Text style={[styles.welcomeText, { color: colors.textSecondary }]}>
                {t("home.welcome")}
              </Text>
              <Text style={[styles.userName, { color: colors.text }]}>
                {user?.name || "User"}! 👋
              </Text>
            </View>

            <View style={[styles.levelBadge, { backgroundColor: colors.emerald500 }]}>
              <Star size={16} color="#ffffff" />
              <Text style={styles.levelText}>
                {t("home.level")} {user?.level || 1}
              </Text>
            </View>
          </View>
        </Animated.View>

        {/* Daily Goals Progress */}
        <Animated.View
          style={[
            styles.goalsCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: fadeAnim,
            },
          ]}
        >
          <LinearGradient
            colors={[colors.emerald500 + "15", colors.emerald500 + "05"]}
            style={styles.goalsGradient}
          >
            <View style={[styles.goalsHeader, isRTL && styles.goalsHeaderRTL]}>
              <View style={styles.goalsIconContainer}>
                <Target size={24} color={colors.emerald500} />
              </View>
              <Text style={[styles.goalsTitle, { color: colors.text }]}>
                {t("home.track_goals")}
              </Text>
            </View>

            <View style={styles.progressGrid}>
              {/* Calories Progress */}
              <View style={[styles.progressItem, { backgroundColor: colors.surface }]}>
                <View style={styles.progressHeader}>
                  <Flame size={16} color="#ef4444" />
                  <Text style={[styles.progressLabel, { color: colors.text }]}>
                    {t("common.calories")}
                  </Text>
                </View>
                <Text style={[styles.progressValue, { color: colors.text }]}>
                  {Math.round(todayNutrition.calories)}
                </Text>
                <Text style={[styles.progressTarget, { color: colors.textSecondary }]}>
                  / {dailyGoals.calories}
                </Text>
                <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: "#ef4444",
                        width: `${Math.min(100, calorieProgress)}%`,
                      },
                    ]}
                  />
                </View>
              </View>

              {/* Water Progress */}
              <View style={[styles.progressItem, { backgroundColor: colors.surface }]}>
                <View style={styles.progressHeader}>
                  <Droplets size={16} color="#3b82f6" />
                  <Text style={[styles.progressLabel, { color: colors.text }]}>
                    {t("home.water")}
                  </Text>
                </View>
                <Text style={[styles.progressValue, { color: colors.text }]}>
                  {waterIntake.cups_consumed}
                </Text>
                <Text style={[styles.progressTarget, { color: colors.textSecondary }]}>
                  / 8 {t("home.cups")}
                </Text>
                <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: "#3b82f6",
                        width: `${Math.min(100, waterProgress)}%`,
                      },
                    ]}
                  />
                </View>

                {/* Water Controls */}
                <View style={styles.waterControls}>
                  <TouchableOpacity
                    style={[
                      styles.waterButton,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                      },
                      waterIntake.cups_consumed <= 0 && styles.waterButtonDisabled,
                    ]}
                    onPress={() => updateWaterIntake(-1)}
                    disabled={isUpdatingWater || waterIntake.cups_consumed <= 0}
                  >
                    <Minus size={16} color={colors.emerald500} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.waterButton,
                      {
                        backgroundColor: colors.emerald500,
                      },
                      waterIntake.cups_consumed >= 25 && styles.waterButtonDisabled,
                    ]}
                    onPress={() => updateWaterIntake(1)}
                    disabled={isUpdatingWater || waterIntake.cups_consumed >= 25}
                  >
                    {isUpdatingWater ? (
                      <ActivityIndicator size="small" color="#ffffff" />
                    ) : (
                      <Plus size={16} color="#ffffff" />
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </LinearGradient>
        </Animated.View>

        {/* User Stats */}
        <Animated.View
          style={[
            styles.statsCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: fadeAnim,
            },
          ]}
        >
          <View style={[styles.statsHeader, isRTL && styles.statsHeaderRTL]}>
            <Text style={[styles.statsTitle, { color: colors.text }]}>
              {t("home.user_stats")}
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(tabs)/statistics")}
              style={styles.viewAllButton}
            >
              <Text style={[styles.viewAllText, { color: colors.emerald500 }]}>
                View All
              </Text>
              <ChevronRight size={16} color={colors.emerald500} />
            </TouchableOpacity>
          </View>

          <View style={styles.statsGrid}>
            <View style={[styles.statItem, { backgroundColor: colors.surface }]}>
              <View style={styles.statIconContainer}>
                <Zap size={20} color="#f59e0b" />
              </View>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {userStats.totalPoints}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                {t("home.total_xp")}
              </Text>
            </View>

            <View style={[styles.statItem, { backgroundColor: colors.surface }]}>
              <View style={styles.statIconContainer}>
                <Activity size={20} color={colors.emerald500} />
              </View>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {userStats.current_streak}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                {t("home.streak")}
              </Text>
            </View>

            <View style={[styles.statItem, { backgroundColor: colors.surface }]}>
              <View style={styles.statIconContainer}>
                <Trophy size={20} color="#8b5cf6" />
              </View>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {userStats.totalAchievements}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                Achievements
              </Text>
            </View>

            <View style={[styles.statItem, { backgroundColor: colors.surface }]}>
              <View style={styles.statIconContainer}>
                <Heart size={20} color="#ef4444" />
              </View>
              <Text style={[styles.statValue, { color: colors.text }]}>
                {userStats.totalMeals}
              </Text>
              <Text style={[styles.statLabel, { color: colors.textSecondary }]}>
                Total Meals
              </Text>
            </View>
          </View>
        </Animated.View>

        {/* Quick Actions */}
        <Animated.View
          style={[
            styles.actionsCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: fadeAnim,
            },
          ]}
        >
          <Text style={[styles.actionsTitle, { color: colors.text }]}>
            {t("home.quick_actions")}
          </Text>

          <View style={styles.actionsGrid}>
            <TouchableOpacity
              style={[styles.actionButton, { backgroundColor: colors.emerald500 }]}
              onPress={() => router.push("/(tabs)/camera")}
            >
              <Camera size={24} color="#ffffff" />
              <Text style={styles.actionButtonText}>
                {t("home.scan_meal")}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.actionButton,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.emerald500,
                  borderWidth: 2,
                },
              ]}
              onPress={() => router.push("/(tabs)/statistics")}
            >
              <TrendingUp size={24} color={colors.emerald500} />
              <Text style={[styles.actionButtonText, { color: colors.emerald500 }]}>
                {t("home.statistics")}
              </Text>
            </TouchableOpacity>
          </View>
        </Animated.View>

        {/* Recent Meals */}
        <Animated.View
          style={[
            styles.recentMealsCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              opacity: fadeAnim,
            },
          ]}
        >
          <View style={[styles.recentMealsHeader, isRTL && styles.recentMealsHeaderRTL]}>
            <Text style={[styles.recentMealsTitle, { color: colors.text }]}>
              {t("home.todays_summary")}
            </Text>
            <TouchableOpacity
              onPress={() => router.push("/(tabs)/history")}
              style={styles.viewAllButton}
            >
              <Text style={[styles.viewAllText, { color: colors.emerald500 }]}>
                View All
              </Text>
              <ChevronRight size={16} color={colors.emerald500} />
            </TouchableOpacity>
          </View>

          {todayNutrition.mealCount > 0 ? (
            <View style={styles.nutritionSummary}>
              <View style={styles.nutritionRow}>
                <View style={[styles.nutritionItem, { backgroundColor: colors.surface }]}>
                  <Text style={[styles.nutritionValue, { color: colors.text }]}>
                    {Math.round(todayNutrition.calories)}
                  </Text>
                  <Text style={[styles.nutritionLabel, { color: colors.textSecondary }]}>
                    Calories
                  </Text>
                </View>
                <View style={[styles.nutritionItem, { backgroundColor: colors.surface }]}>
                  <Text style={[styles.nutritionValue, { color: colors.text }]}>
                    {Math.round(todayNutrition.protein)}g
                  </Text>
                  <Text style={[styles.nutritionLabel, { color: colors.textSecondary }]}>
                    Protein
                  </Text>
                </View>
                <View style={[styles.nutritionItem, { backgroundColor: colors.surface }]}>
                  <Text style={[styles.nutritionValue, { color: colors.text }]}>
                    {Math.round(todayNutrition.carbs)}g
                  </Text>
                  <Text style={[styles.nutritionLabel, { color: colors.textSecondary }]}>
                    Carbs
                  </Text>
                </View>
                <View style={[styles.nutritionItem, { backgroundColor: colors.surface }]}>
                  <Text style={[styles.nutritionValue, { color: colors.text }]}>
                    {Math.round(todayNutrition.fat)}g
                  </Text>
                  <Text style={[styles.nutritionLabel, { color: colors.textSecondary }]}>
                    Fat
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <View style={styles.emptyMeals}>
              <Sparkles size={48} color={colors.textSecondary} />
              <Text style={[styles.emptyMealsText, { color: colors.textSecondary }]}>
                No meals logged today
              </Text>
              <Text style={[styles.emptyMealsSubtext, { color: colors.textSecondary }]}>
                Start by scanning your first meal!
              </Text>
            </View>
          )}
        </Animated.View>
      </ScrollView>

      {/* XP Notification */}
      <XPNotification
        visible={showXPNotification}
        xpGained={xpNotificationData.xpGained}
        leveledUp={xpNotificationData.leveledUp}
        newLevel={xpNotificationData.newLevel}
        newAchievements={xpNotificationData.newAchievements}
        onHide={() => setShowXPNotification(false)}
        language={language}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    paddingBottom: 40,
  },
  header: {
    marginBottom: 24,
  },
  headerContent: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  headerContentRTL: {
    flexDirection: "row-reverse",
  },
  welcomeSection: {
    flex: 1,
  },
  welcomeSectionRTL: {
    alignItems: "flex-end",
  },
  welcomeText: {
    fontSize: 16,
    fontWeight: "500",
    marginBottom: 4,
  },
  userName: {
    fontSize: 24,
    fontWeight: "700",
  },
  levelBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 4,
  },
  levelText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#ffffff",
  },
  goalsCard: {
    borderRadius: 20,
    marginBottom: 20,
    overflow: "hidden",
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 5,
  },
  goalsGradient: {
    padding: 20,
  },
  goalsHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 20,
    gap: 12,
  },
  goalsHeaderRTL: {
    flexDirection: "row-reverse",
  },
  goalsIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(16, 185, 129, 0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  goalsTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  progressGrid: {
    flexDirection: "row",
    gap: 12,
  },
  progressItem: {
    flex: 1,
    padding: 16,
    borderRadius: 16,
    alignItems: "center",
  },
  progressHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
    gap: 4,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: "600",
    textTransform: "uppercase",
  },
  progressValue: {
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 2,
  },
  progressTarget: {
    fontSize: 12,
    marginBottom: 8,
  },
  progressBar: {
    width: "100%",
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 2,
  },
  waterControls: {
    flexDirection: "row",
    marginTop: 12,
    gap: 8,
  },
  waterButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
  },
  waterButtonDisabled: {
    opacity: 0.5,
  },
  statsCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  statsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  statsHeaderRTL: {
    flexDirection: "row-reverse",
  },
  statsTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  viewAllButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: "600",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  statItem: {
    flex: 1,
    minWidth: (screenWidth - 64) / 2,
    padding: 16,
    borderRadius: 16,
    alignItems: "center",
  },
  statIconContainer: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255, 255, 255, 0.8)",
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 8,
  },
  statValue: {
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: "500",
    textAlign: "center",
  },
  actionsCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  actionsTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 16,
  },
  actionsGrid: {
    flexDirection: "row",
    gap: 12,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 16,
    paddingHorizontal: 12,
    borderRadius: 16,
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  actionButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#ffffff",
  },
  recentMealsCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    borderWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 3,
  },
  recentMealsHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  recentMealsHeaderRTL: {
    flexDirection: "row-reverse",
  },
  recentMealsTitle: {
    fontSize: 18,
    fontWeight: "700",
  },
  nutritionSummary: {
    marginTop: 8,
  },
  nutritionRow: {
    flexDirection: "row",
    gap: 8,
  },
  nutritionItem: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    alignItems: "center",
  },
  nutritionValue: {
    fontSize: 16,
    fontWeight: "700",
    marginBottom: 4,
  },
  nutritionLabel: {
    fontSize: 11,
    fontWeight: "500",
    textTransform: "uppercase",
  },
  emptyMeals: {
    alignItems: "center",
    paddingVertical: 32,
    gap: 12,
  },
  emptyMealsText: {
    fontSize: 16,
    fontWeight: "600",
  },
  emptyMealsSubtext: {
    fontSize: 14,
    textAlign: "center",
  },
});