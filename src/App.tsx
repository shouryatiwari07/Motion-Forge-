import { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { findTemplate, motionTemplates, templateGroups } from "./templates/templates";
import { TemplatePreview } from "./templates/TemplatePreview";
import { MatchCutAnimation } from "./templates/matchCutAnimation/MatchCutAnimation";
import { DURATION_FRAMES, FPS, audioClockFrame } from "./templates/matchCutAnimation/timeline";
import { exportMatchCutAnimationMp4 } from "./templates/matchCutAnimation/exportMp4";
import { MapAnimation } from "./templates/mapAnimation/MapAnimation";
import { MapAnimationStudio } from "./templates/mapAnimation/MapAnimationStudio";
import { AppIcon, type AppIconName } from "./ui/AppIcon";
import { MapEditor } from "./editor/MapEditor";
import { MatchCutEditor } from "./editor/MatchCutEditor";
import {
  CanvasTemplateEditor,
  type CanvasEditorConfig,
} from "./editor/CanvasTemplateEditor";
import {
  drawMotionFrame,
  PromptMotionStudio,
} from "./templates/PromptMotionStudio";
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import { MotionAIRenderPage } from "./motion-ai/MotionAIRenderPage";
import type { MotionProject } from "./motion-ai/types";
import {
  ACCOUNTS_ENABLED,
  ADMIN_ENABLED,
  AI_ENABLED,
  PAYMENTS_ENABLED,
  SUPPORT_ENABLED,
} from "./config/features";

// Only reference the AI studio chunk when AI is switched on, so a build with
// AI off does not ship it at all.
const MotionForgeAI = AI_ENABLED
  ? lazy(async () => {
      const module = await import("./motion-ai/MotionForgeAI");
      return { default: module.MotionForgeAI };
    })
  : () => null;

type Page =
  | "home"
  | "templates"
  | "motionforge-ai"
  | "motion-history"
  | "render"
  | "features"
  | "pricing"
  | "payment"
  | "prompt-tips"
  | "tutorial"
  | "admin"
  | "admin-support"
  | "account-settings"
  | "support";
type AuthMode = "login" | "signup";
type AuthStep =
  "credentials" | "captcha" | "twofactor" | "name" | "audience" | "complete";
type LocalAccount = {
  id: string;
  email: string;
  name: string;
  emailVerified?: boolean;
  role?: "owner" | "admin" | "moderator" | "user";
  isAdmin?: boolean;
  canAccessAdmin?: boolean;
  canModerateTickets?: boolean;
  twoFactorEnabled?: boolean;
};
type StaffNotification = {
  id: string;
  ticketId: string;
  title: string;
  detail: string;
  createdAt: number;
  read: boolean;
};
type RenderJob = {
  id: number;
  title: string;
  template: string;
  status: "rendering" | "complete";
  progress: number;
  time: string;
};

const pricingPlans = [
  {
    name: "Sketch",
    price: "$0",
    description: "For exploring the studio.",
    features: ["5 projects", "HD previews", "Core templates"],
  },
  {
    name: "Cutout",
    price: "$19",
    description: "For creators shipping every week.",
    features: ["Unlimited projects", "4K exports", "Full effect library"],
    featured: true,
  },
  {
    name: "Studio",
    price: "$59",
    description: "For teams with a point of view.",
    features: ["Shared workspaces", "Brand presets", "Priority rendering"],
  },
];

function readLocalAccount(): LocalAccount | null {
  try {
    const stored = JSON.parse(
      window.localStorage.getItem("motionforge-account") || "null",
    ) as (LocalAccount & { passwordHash?: string }) | null;
    if (!stored) return null;
    if (!stored.id) return null;
    const account: LocalAccount = {
      id: stored.id,
      email: stored.email,
      name: stored.name,
      emailVerified: stored.emailVerified,
    };
    if (stored.passwordHash)
      window.localStorage.setItem(
        "motionforge-account",
        JSON.stringify(account),
      );
    return account;
  } catch {
    return null;
  }
}

function createCaptchaCode() {
  const groups = [
    "ABCDEFGHJKLMNPQRSTUVWXYZ",
    "abcdefghjkmnpqrstuvwxyz",
    "23456789",
  ];
  const all = groups.join("");
  const randomIndex = (length: number) => {
    const value = new Uint32Array(1);
    window.crypto.getRandomValues(value);
    return value[0] % length;
  };
  const characters = [
    ...groups.map((group) => group[randomIndex(group.length)]),
    ...Array.from({ length: 3 }, () => all[randomIndex(all.length)]),
  ];
  for (let index = characters.length - 1; index > 0; index -= 1) {
    const swapIndex = randomIndex(index + 1);
    [characters[index], characters[swapIndex]] = [
      characters[swapIndex],
      characters[index],
    ];
  }
  return characters.join("");
}

function isPageEnabled(page: Page): boolean {
  if (page === "motionforge-ai" || page === "motion-history" || page === "prompt-tips" || page === "features")
    return AI_ENABLED;
  if (page === "pricing" || page === "payment") return PAYMENTS_ENABLED;
  if (page === "admin" || page === "admin-support") return ADMIN_ENABLED;
  if (page === "support") return SUPPORT_ENABLED;
  if (page === "account-settings") return ACCOUNTS_ENABLED;
  return true;
}

function getPage(): Page {
  const page = readPage();
  if (isPageEnabled(page)) return page;
  window.history.replaceState({}, "", "/templates");
  return "templates";
}

function readPage(): Page {
  const path = window.location.pathname.replace(/\/$/, "") || "/";
  if (path === "/templates") return "templates";
  if (path === "/studio" || path === "/motionforge-ai") {
    window.history.replaceState({}, "", "/create");
    return "motionforge-ai";
  }
  if (path === "/create") return "motionforge-ai";
  if (path === "/motion-history") return "motion-history";
  if (path.startsWith("/render")) return "render";
  if (path === "/features") return "features";
  if (path === "/pricing") return "pricing";
  if (path === "/payment") return "payment";
  if (path === "/prompt-tips") return "prompt-tips";
  if (path === "/tutorial") return "tutorial";
  if (path === "/admin") return "admin";
  if (path === "/admin/support") return "admin-support";
  if (path === "/support") return "support";
  if (path === "/account-settings") return "account-settings";
  return "home";
}

function getInitialPage(): Page {
  return getPage();
}

type MenuIconName =
  | "home"
  | "grid"
  | "spark"
  | "clock"
  | "star"
  | "book"
  | "bulb"
  | "tag"
  | "help"
  | "shield"
  | "inbox"
  | "close"
  | "bell";


const MENU_TO_APP_ICON: Record<MenuIconName, AppIconName> = {
  home: "home",
  grid: "templates",
  spark: "spark",
  clock: "history",
  star: "star",
  book: "book",
  bulb: "bulb",
  tag: "tag",
  help: "help",
  shield: "shield",
  inbox: "inbox",
  close: "close",
  bell: "bell",
};

function MenuIcon({ name }: { name: MenuIconName }) {
  return <AppIcon name={MENU_TO_APP_ICON[name]} size={name === "close" ? 26 : 24} className="hf-icon" />;
}

const SITE_MENU: Array<{
  title: string;
  items: Array<[Page, string, MenuIconName]>;
}> = [
  {
    title: "Create",
    items: [
      ["home", "Home", "home"],
      ["templates", "Templates", "grid"],
      ["motionforge-ai", "Create with AI", "spark"],
      ["motion-history", "Motion history", "clock"],
    ],
  },
  {
    title: "Learn",
    items: [
      ["features", "Features", "star"],
      ["tutorial", "Tutorial", "book"],
      ["prompt-tips", "Prompt tips", "bulb"],
    ],
  },
  {
    title: "Account",
    items: [
      ["pricing", "Pricing", "tag"],
      ["support", "Support", "help"],
    ],
  },
];

function App() {
  const [page, setPage] = useState<Page>(getInitialPage);
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    motionTemplates[0].id,
  );
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [authStep, setAuthStep] = useState<AuthStep>("credentials");
  const [email, setEmail] = useState(() => readLocalAccount()?.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState(() => readLocalAccount()?.name ?? "");
  const [captcha, setCaptcha] = useState("");
  const [captchaQuestion, setCaptchaQuestion] = useState("");
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaAttempts, setCaptchaAttempts] = useState(0);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [audience, setAudience] = useState("");
  const [country, setCountry] = useState("");
  const [organization, setOrganization] = useState("");
  const [experienceLevel, setExperienceLevel] = useState("");
  const [primaryGoal, setPrimaryGoal] = useState("");
  const [authError, setAuthError] = useState("");
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);
  const [googleSignupToken, setGoogleSignupToken] = useState("");
  const [registered, setRegistered] = useState<LocalAccount | null>(
    readLocalAccount,
  );
  const [notice, setNotice] = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isAuthChecked, setIsAuthChecked] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [isAccountSettingsOpen, setIsAccountSettingsOpen] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState<StaffNotification[]>([]);
  const [selectedPlanName, setSelectedPlanName] = useState(
    () => new URLSearchParams(window.location.search).get("plan") || "Cutout",
  );
  const [isSiteMenuOpen, setIsSiteMenuOpen] = useState(false);
  const [prompt, setPrompt] = useState(
    "Create a warm paper cutout reveal for a new creative studio.",
  );
  const [headline, setHeadline] = useState("A little more human.");
  const [assetName, setAssetName] = useState("No image selected");
  const [assetUrl, setAssetUrl] = useState("");
  const [isRendering, setIsRendering] = useState(false);
  const [renderReady, setRenderReady] = useState(false);
  const [renderedVideoUrl, setRenderedVideoUrl] = useState("");
  const navigationLockRef = useRef(false);
  const templateOpenLockRef = useRef(false);
  const renderProjectLockRef = useRef(false);
  const assetUploadSignatureRef = useRef("");

  useEffect(
    () => () => {
      if (assetUrl.startsWith("blob:")) URL.revokeObjectURL(assetUrl);
    },
    [assetUrl],
  );

  useEffect(
    () => () => {
      if (renderedVideoUrl.startsWith("blob:"))
        URL.revokeObjectURL(renderedVideoUrl);
    },
    [renderedVideoUrl],
  );

  const selectedTemplate = useMemo(
    () =>
      findTemplate(selectedTemplateId) ??
      motionTemplates[0],
    [selectedTemplateId],
  );

  useEffect(() => {
    const handlePopState = () => setPage(getPage());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    localStorage.removeItem("motionforge-ai-workspace-v1");
    localStorage.removeItem("motionforge-ai-workspace-active-v1");
    if (!ACCOUNTS_ENABLED) {
      // No accounts in this build: clear anything an older version stored.
      localStorage.removeItem("motionforge-account");
      localStorage.removeItem("motionforge-audience");
      setIsAuthChecked(true);
      return;
    }
    const controller = new AbortController();
    fetch("/api/auth/session", { signal: controller.signal })
      .then(async (response) =>
        response.ok
          ? (response.json() as Promise<{ user: LocalAccount }>)
          : null,
      )
      .then((payload) => {
        if (!payload) return;
        setRegistered(payload.user);
        setEmail(payload.user.email);
        setName(payload.user.name);
        setIsLoggedIn(true);
        localStorage.setItem(
          "motionforge-account",
          JSON.stringify(payload.user),
        );
      })
      .catch((failure) => {
        if ((failure as Error).name !== "AbortError") setIsLoggedIn(false);
      })
      .finally(() => {
        // An aborted check (unmount / StrictMode re-run) must not mark auth as
        // resolved, or guards fire while the user still looks logged out.
        if (!controller.signal.aborted) setIsAuthChecked(true);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5_000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!ACCOUNTS_ENABLED || !isLoggedIn || !registered?.canModerateTickets) {
      setNotifications([]);
      return;
    }
    let active = true;
    const loadNotifications = async () => {
      try {
        const response = await fetch("/api/staff/notifications");
        const payload = await readApiJson(response);
        if (response.ok && active)
          setNotifications(payload.notifications || []);
      } catch {
        /* keep the header quiet during temporary API downtime */
      }
    };
    void loadNotifications();
    // Staff-only poll: 15s and skipped while the tab is hidden (focus refreshes it).
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void loadNotifications();
    }, 15_000);
    window.addEventListener("focus", loadNotifications);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", loadNotifications);
    };
  }, [isLoggedIn, registered?.canModerateTickets]);

  useEffect(() => {
    if (!isSiteMenuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setIsSiteMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [isSiteMenuOpen]);

  const navigate = (requestedPage: Page) => {
    const nextPage = isPageEnabled(requestedPage) ? requestedPage : "templates";
    if (navigationLockRef.current || getPage() === nextPage) return;
    navigationLockRef.current = true;
    const path =
      nextPage === "home"
        ? "/"
        : nextPage === "motionforge-ai"
          ? "/create"
          : nextPage === "admin-support"
            ? "/admin/support"
            : `/${nextPage}`;
    window.history.pushState({}, "", path);
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: "smooth" });
    window.setTimeout(() => {
      navigationLockRef.current = false;
    }, 500);
  };

  const openPayment = (planName: string) => {
    setSelectedPlanName(planName);
    window.history.pushState(
      {},
      "",
      `/payment?plan=${encodeURIComponent(planName)}`,
    );
    setPage("payment");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const startAuth = (mode: AuthMode) => {
    if (!ACCOUNTS_ENABLED) return;
    const captchaCode = createCaptchaCode();
    setAuthMode(mode);
    setAuthStep("credentials");
    setEmail("");
    setPassword("");
    setConfirmPassword("");
    setName("");
    setCaptcha("");
    setCaptchaAttempts(0);
    setTwoFactorCode("");
    setAudience("");
    setCountry("");
    setOrganization("");
    setExperienceLevel("");
    setPrimaryGoal("");
    setCaptchaQuestion(captchaCode);
    setCaptchaAnswer(captchaCode);
    setAuthError("");
    setGoogleSignupToken("");
    setIsAuthOpen(true);
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (!ACCOUNTS_ENABLED) return;
    const token = params.get("google_signup");
    const existing = params.get("auth_existing");
    const missing = params.get("auth_missing");
    if (!token && !existing && !missing) return;
    window.history.replaceState({}, "", window.location.pathname);
    if (existing) {
      startAuth("login");
      setNotice("This Google account already exists. Log in instead.");
      return;
    }
    if (missing) {
      startAuth("signup");
      setNotice("Create your MotionForge account before using Google login.");
      return;
    }
    startAuth("signup");
    fetch(`/api/auth/google/signup/${encodeURIComponent(token || "")}`)
      .then(async (response) => {
        const payload = await readApiJson(response);
        if (!response.ok) throw new Error(payload.error);
        return payload;
      })
      .then((payload) => {
        setEmail(payload.email);
        setName(payload.name || "");
        setGoogleSignupToken(token || "");
      })
      .catch((failure) =>
        setAuthError(
          (failure as Error).message || "Google signup verification failed.",
        ),
      );
  }, []);

  useEffect(() => {
    if (!isAuthChecked || page !== "account-settings") return;
    if (!isLoggedIn) return startAuth("login");
    window.history.replaceState({}, "", "/");
    setPage("home");
    setIsAccountSettingsOpen(true);
  }, [isAuthChecked, isLoggedIn, page]);

  useEffect(() => {
    if (!ADMIN_ENABLED || !isAuthChecked || !["admin", "admin-support"].includes(page)) return;
    if (isLoggedIn && registered?.canAccessAdmin) return;
    window.history.replaceState({}, "", "/");
    setPage("home");
    if (!isLoggedIn) startAuth("login");
    else setNotice("You do not have permission to access MotionForge Admin.");
  }, [isAuthChecked, isLoggedIn, page, registered?.canAccessAdmin]);

  const continueAuth = async () => {
    if (isAuthSubmitting) return;
    if (authStep === "credentials") {
      if (!email.trim() || !password)
        return setAuthError("Enter your ID and password.");
      const normalizedEmail = email.trim().toLowerCase();
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) ||
        normalizedEmail.length > 254
      )
        return setAuthError("Enter a valid email address.");
      if (authMode === "signup" && password !== confirmPassword)
        return setAuthError("Passwords do not match.");
      if (password.length > 128) return setAuthError("Password is too long.");
      if (
        authMode === "signup" &&
        (password.length < 10 ||
          !/[A-Z]/.test(password) ||
          !/[a-z]/.test(password) ||
          !/\d/.test(password))
      )
        return setAuthError(
          "Use 10+ characters with uppercase, lowercase, and a number.",
        );
      setAuthError("");
      setAuthStep("captcha");
      return;
    }
    if (authStep === "captcha" || authStep === "twofactor") {
      if (authStep === "captcha") {
        if (captcha.trim() !== captchaAnswer) {
          const nextAttempt = captchaAttempts + 1;
          if (nextAttempt >= 3) {
            setCaptchaAttempts(0);
            setCaptcha("");
            setAuthError("");
            setIsAuthOpen(false);
            window.history.pushState({}, "", "/");
            setPage("home");
            setNotice("Try logging in again.");
            window.scrollTo({ top: 0, behavior: "smooth" });
            return;
          }
          setCaptchaAttempts(nextAttempt);
          const nextCaptcha = createCaptchaCode();
          setCaptchaQuestion(nextCaptcha);
          setCaptchaAnswer(nextCaptcha);
          setCaptcha("");
          return setAuthError(
            `That CAPTCHA code is not correct. ${3 - nextAttempt} attempt${3 - nextAttempt === 1 ? "" : "s"} remaining.`,
          );
        }
        setCaptchaAttempts(0);
        setAuthError("");
      }
      if (authMode === "login") {
        setIsAuthSubmitting(true);
        try {
          const response = await fetch("/api/auth/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              email: email.trim().toLowerCase(),
              password,
              twoFactorCode,
            }),
          });
          const payload = (await response.json()) as {
            user?: LocalAccount;
            error?: string;
            code?: string;
          };
          if (payload.code === "TWO_FACTOR_REQUIRED") {
            setAuthStep("twofactor");
            setTwoFactorCode("");
            return setAuthError(
              authStep === "twofactor" ? payload.error || "Invalid code." : "",
            );
          }
          if (!response.ok || !payload.user)
            return setAuthError(
              response.status === 429
                ? "Too many login attempts. Try again later."
                : payload.error || "Login failed.",
            );
          setRegistered(payload.user);
          setEmail(payload.user.email);
          setName(payload.user.name);
          setIsLoggedIn(true);
          localStorage.setItem(
            "motionforge-account",
            JSON.stringify(payload.user),
          );
          setPassword("");
          setAuthStep("complete");
        } catch {
          setAuthError("Network error. Check your connection and try again.");
        } finally {
          setIsAuthSubmitting(false);
        }
      } else setAuthStep("name");
      return;
    }
    if (authStep === "name") {
      if (!name.trim())
        return setAuthError("Enter your full name to finish signing up.");
      if (name.trim().length > 80)
        return setAuthError("Name must be 80 characters or fewer.");
      setAuthStep("audience");
      return;
    }
    if (authStep === "audience") {
      if (!audience || !country || !experienceLevel || !primaryGoal)
        return setAuthError("Complete each required profile detail.");
      setIsAuthSubmitting(true);
      try {
        const response = await fetch("/api/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: email.trim().toLowerCase(),
            password,
            name: name.trim(),
            audience,
            country,
            organization,
            experienceLevel,
            primaryGoal,
            googleSignupToken,
          }),
        });
        const payload = (await response.json()) as {
          user?: LocalAccount;
          error?: string;
        };
        if (!response.ok || !payload.user)
          return setAuthError(
            response.status === 409
              ? "An account already exists with this email. Log in instead."
              : response.status === 429
                ? "Too many signup attempts. Try again later."
                : payload.error || "Signup failed.",
          );
        setRegistered(payload.user);
        setEmail(payload.user.email);
        setName(payload.user.name);
        setIsLoggedIn(true);
        localStorage.setItem(
          "motionforge-account",
          JSON.stringify(payload.user),
        );
        localStorage.setItem("motionforge-audience", audience);
        setPassword("");
        setConfirmPassword("");
        setNotice("Your MotionForge profile is ready.");
        setAuthStep("complete");
      } catch {
        setAuthError("Network error. Check your connection and try again.");
      } finally {
        setIsAuthSubmitting(false);
      }
    }
  };

  const selectTemplate = (
    id: string,
    aspect: "9:16" | "16:9" = "16:9",
    customText = "",
  ) => {
    if (templateOpenLockRef.current) return;
    templateOpenLockRef.current = true;
    window.setTimeout(() => {
      templateOpenLockRef.current = false;
    }, 800);
    // Templates run fully in the browser, so they open without an account.
    const preset = findTemplate(id);
    if (!preset) return;
    setSelectedTemplateId(id);
    const templatePrompt =
      customText.trim() ||
      (preset.id === "match-cut-animation"
        ? "cinema"
        : (preset.sampleText ?? preset.description));

    // Clean reset of template session data
    window.sessionStorage.removeItem("motionforge-map-render");
    window.sessionStorage.removeItem("motionforge-match-cut-render");
    window.sessionStorage.removeItem("motionforge-prompt-render");

    if (preset.id === "map-reveal-animation") {
      window.sessionStorage.setItem(
        "motionforge-map-render",
        JSON.stringify({
          personName: "Your Name",
          personRole: "Your role",
          personImage: "/asset/map-default-person.png",
          stateId: "madhya-pradesh",
          theme: "blue",
          aspect,
          enableClouds: true,
          enableCameraZoom: true,
          enableTilt: true,
        }),
      );
    } else if (preset.id === "match-cut-animation") {
      window.sessionStorage.setItem(
        "motionforge-match-cut-render",
        JSON.stringify({ phrase: templatePrompt, aspect, topic: "cinema", anchorWord: "match cut" }),
      );
    } else {
      window.sessionStorage.setItem(
        "motionforge-prompt-render",
        JSON.stringify({
          templateId: preset.id,
          prompt: templatePrompt,
          aspect,
          reference: null,
        }),
      );
    }
    window.history.pushState({}, "", `/render/${preset.id}`);
    setPage("render");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleAssetUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const signature = `${file.name}:${file.size}:${file.lastModified}`;
    if (assetUploadSignatureRef.current === signature) return;
    assetUploadSignatureRef.current = signature;
    window.setTimeout(() => {
      if (assetUploadSignatureRef.current === signature)
        assetUploadSignatureRef.current = "";
    }, 1200);
    setAssetName(file.name);
    setAssetUrl(URL.createObjectURL(file));
    setRenderReady(false);
  };

  const renderProject = () => {
    if (renderProjectLockRef.current || isRendering) return;
    renderProjectLockRef.current = true;
    window.setTimeout(
      () => {
        renderProjectLockRef.current = false;
      },
      renderReady ? 700 : 1700,
    );
    if (renderReady) {
      const project = JSON.stringify(
        {
          template: selectedTemplate.name,
          headline,
          creativeDirection: prompt,
          image: assetName,
          format: "9:16",
          status: "rendered",
        },
        null,
        2,
      );
      const link = document.createElement("a");
      link.href = URL.createObjectURL(
        new Blob([project], { type: "application/json" }),
      );
      link.download = `${selectedTemplate.id}-motionforge-project.json`;
      link.click();
      URL.revokeObjectURL(link.href);
      setNotice("Your custom edited template was downloaded.");
      return;
    }
    setRenderReady(false);
    setIsRendering(true);
    window.setTimeout(() => {
      setIsRendering(false);
      setRenderReady(true);
      setNotice("Preview updated. Use Download MP4 on the render page to export.");
    }, 1500);
  };

  const signOut = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch {
      /* local privacy cleanup still runs */
    }
    window.sessionStorage.clear();
    setIsLoggedIn(false);
    setRegistered(null);
    setShowProfile(false);
    setShowNotifications(false);
    setIsSiteMenuOpen(false);
    setNotifications([]);
    setAssetName("No image selected");
    setAssetUrl("");
    setRenderedVideoUrl("");
    setRenderReady(false);
    setNotice("Signed out.");
    if (["render", "motion-history", "admin", "admin-support"].includes(page))
      navigate("home");
  };

  const firstName = name.trim().split(" ")[0] || "Creator";
  const profileInitial = name.trim().charAt(0).toUpperCase() || "C";
  const profileId =
    email
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "")
      .slice(0, 10) || "creator";

  return (
    <div className="app-shell">
      <header className="site-header">
        <div className="header-brand-group">
          <button
            className="site-menu-trigger site-menu-trigger-logo"
            aria-label="Open site menu"
            aria-expanded={isSiteMenuOpen}
            onClick={() => setIsSiteMenuOpen(true)}
          >
            <i />
            <i />
            <i />
          </button>
          <button
            className="brand hf-brand"
            onClick={() => navigate("home")}
            aria-label="Go to MotionForge home"
          >
            <img src="/logo-icon.png" alt="" />
            <span>
              Motion<b>Forge</b>
            </span>
          </button>
        </div>
        <nav className="main-nav" aria-label="Main navigation">
          <button
            className={page === "templates" ? "active" : ""}
            onClick={() => navigate("templates")}
          >
            Templates
          </button>
          {AI_ENABLED && (
            <button
              className={
                page === "motionforge-ai" || page === "motion-history"
                  ? "active"
                  : ""
              }
              onClick={() => navigate("motionforge-ai")}
            >
              MotionForge AI
            </button>
          )}
          {AI_ENABLED && (
            <button
              className={page === "features" ? "active" : ""}
              onClick={() => navigate("features")}
            >
              Features
            </button>
          )}
          <button
            className={page === "tutorial" ? "active" : ""}
            onClick={() => navigate("tutorial")}
          >
            Tutorial
          </button>
          {SUPPORT_ENABLED && (
            <button
              className={page === "support" ? "active" : ""}
              onClick={() => navigate("support")}
            >
              Support
            </button>
          )}
        </nav>
        <div className="header-actions">
          {!ACCOUNTS_ENABLED ? null : !isAuthChecked ? (
            <div className="header-auth-placeholder" aria-hidden="true" />
          ) : isLoggedIn ? (
            <div className="profile-wrap">
              {registered?.canModerateTickets && (
                <>
                  <button
                    className="notification-trigger"
                    aria-label="Staff notifications"
                    aria-expanded={showNotifications}
                    onClick={() => {
                      setShowNotifications((value) => !value);
                      setShowProfile(false);
                    }}
                  >
                    <MenuIcon name="bell" />
                    {notifications.some((item) => !item.read) && (
                      <span>
                        {notifications.filter((item) => !item.read).length}
                      </span>
                    )}
                  </button>
                  {showNotifications && (
                    <div className="notification-popover">
                      <header>
                        <div>
                          <strong>Notifications</strong>
                          <small>Support activity</small>
                        </div>
                        {notifications.some((item) => !item.read) && (
                          <button
                            onClick={async () => {
                              await fetch("/api/staff/notifications/read", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: "{}",
                              });
                              setNotifications((items) =>
                                items.map((item) => ({ ...item, read: true })),
                              );
                            }}
                          >
                            Mark all read
                          </button>
                        )}
                      </header>
                      <div>
                        {notifications.slice(0, 8).map((item) => (
                          <button
                            key={item.id}
                            className={item.read ? "" : "unread"}
                            onClick={async () => {
                              await fetch("/api/staff/notifications/read", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ id: item.id }),
                              });
                              setNotifications((items) =>
                                items.map((entry) =>
                                  entry.id === item.id
                                    ? { ...entry, read: true }
                                    : entry,
                                ),
                              );
                              setShowNotifications(false);
                              if (registered?.canAccessAdmin) {
                                window.history.pushState(
                                  {},
                                  "",
                                  `/admin/support?ticket=${encodeURIComponent(item.ticketId)}`,
                                );
                                setPage("admin-support");
                              } else navigate("support");
                            }}
                          >
                            <i />
                            <span>
                              <strong>{item.title}</strong>
                              <small>{item.detail}</small>
                              <time>
                                {new Date(item.createdAt).toLocaleString()}
                              </time>
                            </span>
                          </button>
                        ))}
                        {!notifications.length && (
                          <p>No new support notifications.</p>
                        )}
                      </div>
                      <footer>
                        <button
                          onClick={() => {
                            setShowNotifications(false);
                            navigate("support");
                          }}
                        >
                          Open Support
                        </button>
                      </footer>
                    </div>
                  )}
                </>
              )}
              <button
                className="profile-trigger"
                onClick={() => {
                  setShowProfile((value) => !value);
                  setShowNotifications(false);
                }}
              >
                <i>{profileInitial}</i>
                {firstName}
                {registered?.canModerateTickets && (
                  <small className="staff-role-label">{registered.role}</small>
                )}
              </button>
              {showProfile && (
                <div className="profile-popover hf-profile" role="menu" aria-label="Account">
                  <header>
                    <i>{profileInitial}</i>
                    <span>
                      <strong>{name || "Creator"}</strong>
                      <small title={email}>{email}</small>
                    </span>
                  </header>
                  <button
                    className="hf-profile-id"
                    title="Copy account ID"
                    onClick={() => {
                      void navigator.clipboard?.writeText(`MF-${profileId}`);
                      setNotice("Account ID copied.");
                    }}
                  >
                    <span>Account ID</span>
                    <code>MF-{profileId}</code>
                  </button>
                  <nav>
                    {(
                      [
                        ["motion-history", "Motion history", "history"],
                        ["settings", "Account settings", "person"],
                        ["pricing", "Plans & billing", "card"],
                        ["support", "Help & support", "help"],
                      ] as Array<[string, string, AppIconName]>
                    ).map(([target, label, icon]) => (
                      <button
                        key={target}
                        role="menuitem"
                        onClick={() => {
                          setShowProfile(false);
                          if (target === "settings") setIsAccountSettingsOpen(true);
                          else navigate(target as Page);
                        }}
                      >
                        <AppIcon name={icon} size={22} />
                        <span>{label}</span>
                      </button>
                    ))}
                  </nav>
                  <button role="menuitem" className="hf-profile-signout" onClick={signOut}>
                    <AppIcon name="back" size={22} />
                    <span>Sign out</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              <button
                className="text-button"
                onClick={() => startAuth("login")}
              >
                Log in
              </button>
              <button
                className="dark-button small"
                onClick={() => startAuth("signup")}
              >
                Sign up
              </button>
            </>
          )}
        </div>
      </header>

      <button
        className={`site-menu-scrim ${isSiteMenuOpen ? "open" : ""}`}
        aria-label="Close site menu"
        onClick={() => setIsSiteMenuOpen(false)}
      />
      <aside
        className={`site-menu-drawer hf-drawer ${isSiteMenuOpen ? "open" : ""}`}
        aria-hidden={!isSiteMenuOpen}
        {...(isSiteMenuOpen ? {} : { inert: "" })}
      >
        <header>
          <button
            className="hf-drawer-brand"
            onClick={() => {
              navigate("home");
              setIsSiteMenuOpen(false);
            }}
          >
            <img src="/logo-icon.png" alt="" />
            <span>
              Motion<b>Forge</b>
            </span>
          </button>
          <button
            className="hf-drawer-close"
            aria-label="Close site menu"
            onClick={() => setIsSiteMenuOpen(false)}
          >
            <MenuIcon name="close" />
          </button>
        </header>
        <nav aria-label="Site menu">
          {SITE_MENU.map((group) => ({
            ...group,
            items: group.items.filter(([destination]) => isPageEnabled(destination)),
          }))
            .filter((group) => group.items.length > 0)
            .map((group) => (
            <div className="hf-drawer-group" key={group.title}>
              <p>{group.title}</p>
              {group.items.map(([destination, label, icon]) => (
                <button
                  key={destination}
                  className={page === destination ? "active" : ""}
                  aria-current={page === destination ? "page" : undefined}
                  onClick={() => {
                    setIsSiteMenuOpen(false);
                    if (destination === "motion-history" && !isLoggedIn)
                      return startAuth("login");
                    navigate(destination);
                  }}
                >
                  <MenuIcon name={icon} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          ))}
          {ADMIN_ENABLED && registered?.canAccessAdmin && (
            <div className="hf-drawer-group">
              <p>Admin</p>
              {(
                [
                  ["admin", "Admin console", "shield"],
                  ["admin-support", "Support requests", "inbox"],
                ] as Array<[Page, string, MenuIconName]>
              ).map(([destination, label, icon]) => (
                <button
                  key={destination}
                  className={page === destination ? "active" : ""}
                  onClick={() => {
                    navigate(destination);
                    setIsSiteMenuOpen(false);
                  }}
                >
                  <MenuIcon name={icon} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          )}
        </nav>
        <footer>
          {!ACCOUNTS_ENABLED ? null : isLoggedIn ? (
            <div className="hf-drawer-account">
              <i>{profileInitial}</i>
              <span>
                <strong>{name || "Creator"}</strong>
                <small>{email}</small>
              </span>
              <div>
                <button
                  className="hf-btn ghost"
                  onClick={() => {
                    setIsSiteMenuOpen(false);
                    setIsAccountSettingsOpen(true);
                  }}
                >
                  Settings
                </button>
                <button className="hf-btn ghost" onClick={signOut}>
                  Sign out
                </button>
              </div>
            </div>
          ) : (
            <div className="hf-drawer-auth">
              <button
                className="hf-btn ghost"
                onClick={() => {
                  setIsSiteMenuOpen(false);
                  startAuth("login");
                }}
              >
                Log in
              </button>
              <button
                className="hf-btn"
                onClick={() => {
                  setIsSiteMenuOpen(false);
                  startAuth("signup");
                }}
              >
                Sign up free
              </button>
            </div>
          )}
        </footer>
      </aside>

      <main>
        {page === "home" && (
          <HomePage
            prompt={prompt}
            setPrompt={setPrompt}
            onTemplates={() => navigate("templates")}
            onStudio={() => navigate("motionforge-ai")}
            onOpenTemplate={(id) => selectTemplate(id, "16:9", "")}
          />
        )}
        {page === "templates" && (
          <TemplatesPage
            selectedId={selectedTemplateId}
            onSelect={selectTemplate}
          />
        )}
        {AI_ENABLED && (page === "motionforge-ai" || page === "motion-history") && (
          <Suspense
            fallback={
              <div className="route-loading">
                <i />
                <span>Loading MotionForge AI</span>
              </div>
            }
          >
            <MotionForgeAI
              isLoggedIn={isLoggedIn}
              onRequireAuth={() => startAuth("login")}
              historyMode={page === "motion-history"}
              accountId={registered?.id || ""}
            />
          </Suspense>
        )}
        {page === "render" && (
          <RenderRouter onBack={() => navigate("templates")} />
        )}
        {PAYMENTS_ENABLED && page === "pricing" && (
          <PricingPage
            onSelect={(plan) =>
              plan.price === "$0" ? startAuth("signup") : openPayment(plan.name)
            }
          />
        )}
        {PAYMENTS_ENABLED && page === "payment" && (
          <PaymentPage
            planName={selectedPlanName}
            isLoggedIn={isLoggedIn}
            onLogin={() => startAuth("login")}
            onBack={() => navigate("pricing")}
            onNotice={setNotice}
          />
        )}
        {AI_ENABLED && page === "features" && (
          <FeaturesPage
            onCreate={() => navigate("motionforge-ai")}
            onTemplates={() => navigate("templates")}
          />
        )}
        {AI_ENABLED && page === "prompt-tips" && (
          <PromptTipsPage onCreate={() => navigate("motionforge-ai")} />
        )}
        {page === "tutorial" && (
          <TutorialPage
            onTemplates={() => navigate("templates")}
            onStudio={() => navigate("motionforge-ai")}
          />
        )}
        {ADMIN_ENABLED && page === "admin" &&
          (!isAuthChecked || !isLoggedIn || !registered?.canAccessAdmin) && (
            <div className="route-loading">
              <i />
              <span>Checking secure session</span>
            </div>
          )}
        {ADMIN_ENABLED && page === "admin" &&
          isAuthChecked &&
          isLoggedIn &&
          registered?.canAccessAdmin && (
            <AdminPanel
              hasAccess
              onLogin={() => startAuth("login")}
              onHome={() => navigate("home")}
              onSupport={() => navigate("admin-support")}
            />
          )}
        {ADMIN_ENABLED && page === "admin-support" &&
          (!isAuthChecked || !isLoggedIn || !registered?.canAccessAdmin) && (
            <div className="route-loading">
              <i />
              <span>Checking secure session</span>
            </div>
          )}
        {ADMIN_ENABLED && page === "admin-support" &&
          isAuthChecked &&
          isLoggedIn &&
          registered?.canAccessAdmin && (
            <AdminSupportPage onBack={() => navigate("admin")} />
          )}
        {SUPPORT_ENABLED && page === "support" && (
          <SupportCenter
            isLoggedIn={isLoggedIn}
            onLogin={() => startAuth("login")}
          />
        )}
      </main>

      {page !== "motionforge-ai" && page !== "motion-history" && (
        <footer className="site-footer">
          <span>MotionForge / made for moving ideas</span>
          <div>
            {PAYMENTS_ENABLED && (
              <button onClick={() => navigate("pricing")}>Plans</button>
            )}
            <button onClick={() => navigate("templates")}>Templates</button>
            <button onClick={() => navigate("tutorial")}>Tutorial</button>
            {AI_ENABLED && (
              <button onClick={() => navigate("motionforge-ai")}>
                MotionForge AI
              </button>
            )}
          </div>
        </footer>
      )}

      {notice && (
        <button className="toast" onClick={() => setNotice("")}>
          {notice}
        </button>
      )}
      {ACCOUNTS_ENABLED && isAuthOpen && (
        <AuthModal
          mode={authMode}
          step={authStep}
          email={email}
          setEmail={setEmail}
          password={password}
          setPassword={setPassword}
          confirmPassword={confirmPassword}
          setConfirmPassword={setConfirmPassword}
          name={name}
          setName={setName}
          captcha={captcha}
          setCaptcha={setCaptcha}
          twoFactorCode={twoFactorCode}
          setTwoFactorCode={setTwoFactorCode}
          audience={audience}
          setAudience={setAudience}
          country={country}
          setCountry={setCountry}
          organization={organization}
          setOrganization={setOrganization}
          experienceLevel={experienceLevel}
          setExperienceLevel={setExperienceLevel}
          primaryGoal={primaryGoal}
          setPrimaryGoal={setPrimaryGoal}
          question={captchaQuestion}
          error={authError}
          submitting={isAuthSubmitting}
          onContinue={continueAuth}
          onClose={() => setIsAuthOpen(false)}
          onSwitch={() => startAuth(authMode === "login" ? "signup" : "login")}
          onGoogle={() => {
            window.location.href = `/api/auth/google?mode=${authMode}`;
          }}
          emailLocked={Boolean(googleSignupToken)}
        />
      )}
      {ACCOUNTS_ENABLED && isAccountSettingsOpen && isLoggedIn && (
        <AccountSettingsModal onClose={() => setIsAccountSettingsOpen(false)} />
      )}
    </div>
  );
}

function AccountSettingsModal({ onClose }: { onClose: () => void }) {
  const [details, setDetails] = useState<{
    user: LocalAccount;
    account: {
      audience: string;
      country: string;
      organization: string;
      experienceLevel: string;
      primaryGoal: string;
      provider: string;
      createdAt: number;
      twoFactorEnabled: boolean;
      hasPassword: boolean;
      activeSessions: number;
    };
  } | null>(null);
  const [secret, setSecret] = useState("");
  const [uri, setUri] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [sessions, setSessions] = useState<
    Array<{ id: string; current: boolean; createdAt: number; device: string }>
  >([]);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [disableCode, setDisableCode] = useState("");
  const load = async () => {
    const response = await fetch("/api/account", { cache: "no-store" });
    const payload = await readApiJson(response);
    if (!response.ok)
      throw new Error(payload.error || "Unable to load account.");
    setDetails(payload);
    const sessionResponse = await fetch("/api/account/sessions", {
      cache: "no-store",
    });
    const sessionPayload = await readApiJson(sessionResponse);
    if (sessionResponse.ok) setSessions(sessionPayload.sessions || []);
  };
  useEffect(() => {
    load().catch((failure) => setError((failure as Error).message));
  }, []);
  const beginTwoFactor = async () => {
    setError("");
    const response = await fetch("/api/account/2fa/setup", { method: "POST" });
    const payload = await readApiJson(response);
    if (!response.ok) return setError(payload.error || "2FA setup failed.");
    setSecret(payload.secret);
    setUri(payload.uri);
  };
  const confirmTwoFactor = async () => {
    const response = await fetch("/api/account/2fa/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    const payload = await readApiJson(response);
    if (!response.ok)
      return setError(payload.error || "Code verification failed.");
    setSecret("");
    setUri("");
    setCode("");
    await load();
  };
  const revokeOtherSessions = async () => {
    const response = await fetch("/api/account/sessions/revoke-others", {
      method: "POST",
    });
    const payload = await readApiJson(response);
    if (!response.ok)
      return setError(payload.error || "Could not revoke sessions.");
    await load();
  };
  const changePassword = async () => {
    const response = await fetch("/api/account/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const payload = await readApiJson(response);
    if (!response.ok)
      return setError(payload.error || "Password change failed.");
    setCurrentPassword("");
    setNewPassword("");
    setError("");
  };
  const disableTwoFactor = async () => {
    const response = await fetch("/api/account/2fa/disable", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: disableCode }),
    });
    const payload = await readApiJson(response);
    if (!response.ok)
      return setError(payload.error || "Could not disable 2FA.");
    setDisableCode("");
    await load();
  };
  return (
    <div
      className="account-settings-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="account-settings-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="account-settings-title"
      >
        <button
          className="account-settings-close"
          aria-label="Close account settings"
          onClick={onClose}
        >
          &times;
        </button>
        <header>
          <img src="/logos/motionforge-mark.png" alt="" />
          <span>MotionForge account</span>
          <h2 id="account-settings-title">Account settings</h2>
          <p>Private details and sign-in security for your account.</p>
        </header>
        {error && <div className="support-error">{error}</div>}
        {!details && (
          <div className="account-settings-loading">Loading account...</div>
        )}
        {details && (
          <div className="account-settings-grid">
            <section>
              <h2>Profile</h2>
              <dl>
                <div>
                  <dt>Name</dt>
                  <dd>{details.user.name}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{details.user.email}</dd>
                </div>
                <div>
                  <dt>Account ID</dt>
                  <dd>{details.user.id}</dd>
                </div>
                <div>
                  <dt>Account type</dt>
                  <dd>{details.account.audience}</dd>
                </div>
                <div>
                  <dt>Primary goal</dt>
                  <dd>{details.account.primaryGoal}</dd>
                </div>
                <div>
                  <dt>Experience</dt>
                  <dd>{details.account.experienceLevel}</dd>
                </div>
                <div>
                  <dt>Country</dt>
                  <dd>{details.account.country}</dd>
                </div>
                <div>
                  <dt>Organization</dt>
                  <dd>{details.account.organization}</dd>
                </div>
                <div>
                  <dt>Sign-in provider</dt>
                  <dd>{details.account.provider}</dd>
                </div>
                <div>
                  <dt>Created</dt>
                  <dd>
                    {new Date(details.account.createdAt).toLocaleDateString()}
                  </dd>
                </div>
              </dl>
            </section>
            <section>
              <h2>Two-factor authentication</h2>
              <p>Add a six-digit authenticator code to password sign-in.</p>
              {details.account.twoFactorEnabled ? (
                <div className="two-factor-setup">
                  <strong className="two-factor-enabled">2FA is enabled</strong>
                  <label>
                    Code to disable 2FA
                    <input
                      value={disableCode}
                      maxLength={6}
                      inputMode="numeric"
                      onChange={(event) =>
                        setDisableCode(event.target.value.replace(/\D/g, ""))
                      }
                    />
                  </label>
                  <button
                    disabled={disableCode.length !== 6}
                    onClick={disableTwoFactor}
                  >
                    Disable 2FA
                  </button>
                </div>
              ) : secret ? (
                <div className="two-factor-setup">
                  <p>
                    Open this setup link in your authenticator app, or enter the
                    secret manually.
                  </p>
                  <a href={uri}>Open authenticator setup</a>
                  <code>{secret}</code>
                  <label>
                    Verification code
                    <input
                      value={code}
                      maxLength={6}
                      inputMode="numeric"
                      onChange={(event) =>
                        setCode(event.target.value.replace(/\D/g, ""))
                      }
                    />
                  </label>
                  <button
                    disabled={code.length !== 6}
                    onClick={confirmTwoFactor}
                  >
                    Verify and enable 2FA
                  </button>
                </div>
              ) : (
                <button onClick={beginTwoFactor}>Add 2FA</button>
              )}
            </section>
            <section className="account-security-wide">
              <h2>Active sessions</h2>
              <p>Devices currently signed in to your MotionForge account.</p>
              <div className="account-session-list">
                {sessions.map((session) => (
                  <div key={session.id}>
                    <span>
                      <strong>
                        {session.current ? "This device" : "Signed-in device"}
                      </strong>
                      <small>{session.device}</small>
                    </span>
                    <time>
                      {new Date(session.createdAt).toLocaleDateString()}
                    </time>
                  </div>
                ))}
              </div>
              {sessions.length > 1 && (
                <button onClick={revokeOtherSessions}>
                  Sign out other devices
                </button>
              )}
            </section>
            {details.account.hasPassword && (
              <section className="account-security-wide account-password-change">
                <h2>Change password</h2>
                <div>
                  <label>
                    Current password
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(event) =>
                        setCurrentPassword(event.target.value)
                      }
                    />
                  </label>
                  <label>
                    New password
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                    />
                  </label>
                </div>
                <button
                  disabled={!currentPassword || newPassword.length < 10}
                  onClick={changePassword}
                >
                  Update password
                </button>
              </section>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

type SupportTicket = {
  id: string;
  ownerName: string;
  ownerEmail: string;
  subject: string;
  category: string;
  status: string;
  priority: string;
  createdAt: number;
  updatedAt: number;
  unreadNotifications?: number;
  messages: Array<{
    id: string;
    authorName: string;
    authorRole: string;
    text: string;
    createdAt: number;
  }>;
};

const supportFaqs = [
  [
    "Why is AI generation taking longer than expected?",
    "Complex video generation can take several minutes. Keep the tab open and wait for the progress state to finish.",
  ],
  [
    "Why did my generation fail?",
    "Check your connection, retry once, and simplify unusually long prompts. Persistent failures may indicate provider capacity or quota limits.",
  ],
  [
    "Why is my generated motion irrelevant?",
    "Name the subject, action, visual style, camera movement, duration, and anything that must not appear.",
  ],
  [
    "How do I write a strong motion prompt?",
    "Describe one clear outcome, then specify scenes in order, colors, pace, camera direction, and final framing.",
  ],
  [
    "Can I stop a generation?",
    "Use Stop while MotionForge is thinking. Provider processing may take a moment to acknowledge cancellation.",
  ],
  [
    "Where can I find previous motions?",
    "Open Motion History from the side menu. History is private to the signed-in account.",
  ],
  [
    "Why is Motion History empty?",
    "Confirm you are signed into the same account that created the motion and that browser storage was not cleared.",
  ],
  [
    "How do I create a new chat?",
    "Open MotionForge AI and select New chat. The composer will switch to a clean conversation.",
  ],
  [
    "How do I rename a chat?",
    "Open the chat options menu beside its title and choose Rename.",
  ],
  [
    "How do I delete a chat?",
    "Open the chat options menu, choose Delete, and confirm the action.",
  ],
  [
    "Can deleted chats be restored?",
    "Deleted local chats cannot currently be restored, so confirm carefully before removal.",
  ],
  [
    "Why do I need to log in?",
    "Authentication keeps chats, uploads, renders, and tickets separated between different users.",
  ],
  [
    "Why was I signed out?",
    "Sessions expire after 30 days or when you explicitly sign out. Browser cookie restrictions can also end a session.",
  ],
  [
    "Why does Google login show the wrong app name?",
    "The displayed name comes from the Google Cloud OAuth branding configuration.",
  ],
  [
    "Why did Google login fail?",
    "Check that the OAuth client and secret are configured and the redirect URL exactly matches the current site origin.",
  ],
  [
    "Can I use email and password instead?",
    "Yes. Choose email login and enter the exact credentials used during signup.",
  ],
  [
    "Why can I not sign up twice with one email?",
    "Each normalized email belongs to one account. Use Log in or Google with that same address.",
  ],
  [
    "How does captcha capitalization work?",
    "Captcha answers are case-sensitive. Enter uppercase and lowercase letters exactly as shown.",
  ],
  [
    "What happens after three wrong captchas?",
    "The auth flow closes and asks you to begin login again with a fresh captcha.",
  ],
  [
    "How long does a session last?",
    "A valid MotionForge session remains active for up to 30 days unless you sign out.",
  ],
  [
    "Who can access the Admin Console?",
    "Only the protected Owner and users explicitly assigned the Admin role can access it.",
  ],
  [
    "What can a Moderator do?",
    "Moderators can read all support tickets and reply. They cannot manage roles, users, priority, or ticket status.",
  ],
  [
    "What can an Admin do?",
    "Admins can access the console, manage user roles, and manage support tickets, except the protected Owner role.",
  ],
  [
    "What can the Owner do?",
    "The Owner has supreme access and cannot be demoted through the admin interface.",
  ],
  [
    "Are my chats visible to other users?",
    "No. Chat storage and backend video access are scoped to the authenticated account ID.",
  ],
  [
    "Are my tickets private?",
    "Users see only their own tickets. Authorized support staff can view them to provide help.",
  ],
  [
    "Can staff see my password?",
    "No. Passwords are never returned to the UI or admin APIs and only derived password data is stored.",
  ],
  [
    "Can staff see API keys?",
    "No. Provider keys and OAuth secrets are excluded from all admin and support responses.",
  ],
  [
    "How do I create a support ticket?",
    "Choose Chat, select New ticket, add a clear subject and details, then submit.",
  ],
  [
    "How do I reply to support?",
    "Open your ticket, write in the reply box, and select Send reply.",
  ],
  [
    "Can I reopen a resolved ticket?",
    "Replying to your resolved ticket automatically moves it back to Open.",
  ],
  [
    "What does In progress mean?",
    "A staff member has reviewed the ticket and is actively working on it.",
  ],
  [
    "What does Resolved mean?",
    "The team believes the reported problem has been addressed. You can reply if help is still needed.",
  ],
  [
    "What does Closed mean?",
    "The conversation is complete. Create a new ticket for an unrelated issue.",
  ],
  [
    "How should I report a bug?",
    "Include the page, exact steps, expected result, actual result, and any visible error message.",
  ],
  [
    "Should I include my API key in a ticket?",
    "Never include passwords, API keys, OAuth secrets, payment details, or captcha answers.",
  ],
  [
    "Why does a video show a black screen?",
    "Reload once, confirm the generation completed, and create a ticket if the video endpoint still fails.",
  ],
  [
    "Why will a video not play?",
    "Check network connectivity and browser media support, then retry from Motion History.",
  ],
  [
    "Can I download a generated video?",
    "Use the download action beneath a completed Gemini video result.",
  ],
  [
    "Why is seeking in a video slow?",
    "A newly generated video may still be loading. Wait for buffering to complete before seeking.",
  ],
  [
    "Which aspect ratios are supported?",
    "MotionForge currently maps generation to landscape 16:9 or vertical 9:16 output.",
  ],
  [
    "How long are AI videos?",
    "The current Gemini video pipeline requests an eight-second generated clip.",
  ],
  [
    "Can I generate vertical videos?",
    "Yes. Select the 9:16 aspect ratio before generating.",
  ],
  [
    "Why is generated text misspelled?",
    "Video models can struggle with text. Ask for clean negative space and add exact text as a deterministic overlay.",
  ],
  [
    "How do templates work?",
    "Choose a template, adjust its content and visual controls, preview it, then render or export.",
  ],
  [
    "Where are Prompt Tips?",
    "Prompt Tips is available from the side navigation rather than the main top bar.",
  ],
  [
    "Where is the tutorial?",
    "Open the hamburger menu and select Tutorial for template and MotionForge AI walkthroughs.",
  ],
  [
    "How do payments work?",
    "Choose a plan from Pricing. No charge occurs until a real payment provider is configured and confirms checkout.",
  ],
  [
    "How do I protect my account?",
    "Use a unique password, keep Google secure, never share credentials, and sign out on shared devices.",
  ],
  [
    "How do I contact the team after trying FAQs?",
    "Open any answer, then use the Chat now prompt or switch to Chat in the Support sidebar.",
  ],
] as const;

async function readApiJson(response: Response) {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("application/json"))
    throw new Error(
      response.ok
        ? "The server returned an unexpected response. Please retry."
        : "Support is temporarily unavailable. Please retry in a moment.",
    );
  return response.json();
}

async function markTicketNotificationRead(ticketId: string) {
  await fetch("/api/staff/notifications/read", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ticketId }),
  });
}

function SupportCenter({
  isLoggedIn,
  onLogin,
}: {
  isLoggedIn: boolean;
  onLogin: () => void;
}) {
  const [view, setView] = useState<"faq" | "chat" | "resolved">("faq");
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [faqSearch, setFaqSearch] = useState("");
  const [helpPrompt, setHelpPrompt] = useState(false);
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState("__new__");
  const [staff, setStaff] = useState(false);
  const [canManage, setCanManage] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [chatModalOpen, setChatModalOpen] = useState(false);
  const filteredFaqs = supportFaqs
    .map((item, index) => ({ item, index }))
    .filter(({ item }) =>
      `${item[0]} ${item[1]}`.toLowerCase().includes(faqSearch.toLowerCase()),
    );
  const displayedTickets = tickets.filter((ticket) =>
    view === "resolved"
      ? ["resolved", "closed"].includes(ticket.status)
      : !["resolved", "closed"].includes(ticket.status),
  );
  const selected = displayedTickets.find((ticket) => ticket.id === selectedId);
  useEffect(() => {
    const thread = document.querySelector<HTMLElement>(
      ".support-center .ticket-messages",
    );
    if (thread)
      thread.scrollTo({ top: thread.scrollHeight, behavior: "smooth" });
  }, [selectedId, selected?.messages.length]);
  const load = async () => {
    const response = await fetch("/api/support/tickets");
    const payload = await readApiJson(response);
    if (!response.ok)
      throw new Error(payload.error || "Unable to load support.");
    setTickets(payload.tickets);
    setStaff(payload.staff);
    setCanManage(payload.canManage);
  };
  useEffect(() => {
    if (isLoggedIn)
      load().catch((failure) => setError((failure as Error).message));
  }, [isLoggedIn]);
  useEffect(() => {
    if (!helpPrompt) return;
    const timer = window.setTimeout(() => setHelpPrompt(false), 10_000);
    return () => window.clearTimeout(timer);
  }, [helpPrompt, openFaq]);
  const openAnswer = (index: number) => {
    setOpenFaq((current) => (current === index ? null : index));
    setHelpPrompt(true);
  };
  const openChat = () => {
    setHelpPrompt(false);
    if (!isLoggedIn) return onLogin();
    setView("chat");
    setSelectedId("__new__");
    setChatModalOpen(true);
  };
  const create = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, category, message }),
      });
      const payload = await readApiJson(response);
      if (!response.ok)
        throw new Error(payload.error || "Ticket creation failed.");
      setSubject("");
      setCategory("");
      setMessage("");
      setSelectedId(payload.ticket.id);
      setChatModalOpen(false);
      await load();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    if (!selected || !reply.trim()) return;
    try {
      const response = await fetch(
        `/api/support/tickets/${selected.id}/replies`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message: reply }),
        },
      );
      const payload = await readApiJson(response);
      if (!response.ok) throw new Error(payload.error || "Reply failed.");
      setReply("");
      await load();
    } catch (failure) {
      setError((failure as Error).message);
    }
  };
  const update = async (changes: Record<string, string>) => {
    if (!selected || !canManage) return;
    try {
      const response = await fetch(`/api/support/tickets/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(changes),
      });
      const payload = await readApiJson(response);
      if (!response.ok) throw new Error(payload.error || "Update failed.");
      await load();
    } catch (failure) {
      setError((failure as Error).message);
    }
  };
  return (
    <section className="support-center">
      <aside className="support-center-nav">
        <div>
          <img src="/logos/motionforge-mark.png" alt="" />
          <span>
            <strong>Support</strong>
            <small>{staff ? "Staff desk" : "Help center"}</small>
          </span>
        </div>
        <button
          className={view === "faq" ? "active" : ""}
          onClick={() => setView("faq")}
        >
          <b><AppIcon name="help" size={20} /></b>
          <span>Common problems</span>
        </button>
        <button
          className={view === "chat" ? "active" : ""}
          onClick={() => {
            if (!isLoggedIn) return onLogin();
            setView("chat");
            if (!staff) {
              setSelectedId("__new__");
              setChatModalOpen(true);
            }
          }}
        >
          <b><AppIcon name="chat" size={20} /></b>
          <span>Chat</span>
        </button>
        {staff && (
          <button
            className={view === "resolved" ? "active" : ""}
            onClick={() => setView("resolved")}
          >
            <b><AppIcon name="check" size={20} /></b>
            <span>Resolved</span>
          </button>
        )}
      </aside>
      <main>
        {error && <div className="support-error">{error}</div>}
        {view === "faq" ? (
          <div className="faq-view">
            <header>
              <span>Help center</span>
              <h1>Frequently asked problems</h1>
              <p>
                Start with a quick answer. The support team is one click away.
              </p>
              <input
                value={faqSearch}
                onChange={(event) => setFaqSearch(event.target.value)}
                placeholder="Search all 50 answers"
              />
            </header>
            <div className="support-topic-tabs" aria-label="FAQ topics">
              {[
                "All",
                "AI generation",
                "Account",
                "Tickets",
                "Privacy",
                "Billing",
              ].map((topic) => (
                <button
                  key={topic}
                  className={
                    (topic === "All" && !faqSearch) || faqSearch === topic
                      ? "active"
                      : ""
                  }
                  onClick={() => setFaqSearch(topic === "All" ? "" : topic)}
                >
                  {topic}
                </button>
              ))}
              <button className="support-topic-chat" onClick={openChat}>
                Contact support
              </button>
            </div>
            <div className="faq-list">
              {filteredFaqs.map(({ item, index }) => (
                <article
                  key={item[0]}
                  className={openFaq === index ? "open" : ""}
                >
                  <button onClick={() => openAnswer(index)}>
                    <span>{String(index + 1).padStart(2, "0")}</span>
                    <strong>{item[0]}</strong>
                    <i>+</i>
                  </button>
                  {openFaq === index && <p>{item[1]}</p>}
                </article>
              ))}
            </div>
          </div>
        ) : !isLoggedIn ? null : (
          <div className="support-chat-view">
            <header>
              <div>
                <span>
                  {view === "resolved" ? "ARCHIVE" : "PRIVATE SUPPORT"}
                </span>
                <h1>
                  {view === "resolved"
                    ? "Resolved tickets"
                    : staff
                      ? "Support queue"
                      : "Chat with support"}
                </h1>
              </div>
              {view === "chat" && (
                <button
                  onClick={() => {
                    setSelectedId("__new__");
                    setChatModalOpen(true);
                  }}
                >
                  New ticket
                </button>
              )}
            </header>
            <div className="support-chat-layout">
              <aside>
                <div className="ticket-list-header">
                  <strong>
                    {view === "resolved" ? "Resolved" : "Open requests"}
                  </strong>
                  <span>{displayedTickets.length}</span>
                </div>
                {displayedTickets.map((ticket) => (
                  <button
                    key={ticket.id}
                    className={selected?.id === ticket.id ? "active" : ""}
                    onClick={() => {
                      setSelectedId(ticket.id);
                      if (staff && ticket.unreadNotifications) {
                        void markTicketNotificationRead(ticket.id);
                        setTickets((items) =>
                          items.map((entry) =>
                            entry.id === ticket.id
                              ? { ...entry, unreadNotifications: 0 }
                              : entry,
                          ),
                        );
                      }
                    }}
                  >
                    <strong>
                      {ticket.subject}
                      {Boolean(ticket.unreadNotifications) && (
                        <b className="ticket-unread-count">
                          {ticket.unreadNotifications}
                        </b>
                      )}
                    </strong>
                    <small>{staff ? ticket.ownerEmail : ticket.category}</small>
                    <i>{ticket.status.replace("_", " ")}</i>
                  </button>
                ))}
                {!displayedTickets.length && <p>No tickets in this view.</p>}
              </aside>
              <section>
                {selected ? (
                  <>
                    <header className="ticket-header">
                      <div>
                        <small>
                          {selected.category} / {selected.id.slice(0, 8)}
                        </small>
                        <h2>{selected.subject}</h2>
                        <p>
                          {selected.ownerName} · {selected.ownerEmail}
                        </p>
                      </div>
                      {canManage && (
                        <div>
                          <select
                            value={selected.priority}
                            onChange={(event) =>
                              update({ priority: event.target.value })
                            }
                          >
                            {["low", "normal", "high", "urgent"].map(
                              (value) => (
                                <option key={value}>{value}</option>
                              ),
                            )}
                          </select>
                          <select
                            value={selected.status}
                            onChange={(event) =>
                              update({ status: event.target.value })
                            }
                          >
                            {["open", "in_progress", "resolved", "closed"].map(
                              (value) => (
                                <option key={value} value={value}>
                                  {value.replace("_", " ")}
                                </option>
                              ),
                            )}
                          </select>
                        </div>
                      )}
                    </header>
                    <div className="ticket-messages">
                      {selected.messages.map((entry) => (
                        <article
                          key={entry.id}
                          className={entry.authorRole !== "user" ? "staff" : ""}
                        >
                          <header>
                            {entry.authorRole !== "user" && (
                              <img
                                className="ticket-support-logo"
                                src="/logos/motionforge-mark.png"
                                alt=""
                              />
                            )}
                            <strong>{entry.authorName}</strong>
                            <b>{entry.authorRole}</b>
                            <time>
                              {new Date(entry.createdAt).toLocaleString()}
                            </time>
                          </header>
                          <p>{entry.text}</p>
                        </article>
                      ))}
                    </div>
                    <div className="ticket-reply">
                      <textarea
                        rows={3}
                        value={reply}
                        onChange={(event) => setReply(event.target.value)}
                        placeholder="Write a reply"
                      />
                      <button onClick={send}>Send reply</button>
                    </div>
                  </>
                ) : view === "chat" ? (
                  <div className="support-empty">
                    Choose an existing ticket or start a new support chat.
                  </div>
                ) : (
                  <div className="support-empty">
                    Select a resolved ticket to read it.
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </main>
      {helpPrompt && (
        <div className="faq-help-prompt">
          <button aria-label="Dismiss" onClick={() => setHelpPrompt(false)}>
            ×
          </button>
          <span>
            <strong>Still need help?</strong>
            <small>Talk directly with MotionForge support.</small>
          </span>
          <button onClick={openChat}>Chat now</button>
        </div>
      )}
      {chatModalOpen && isLoggedIn && (
        <div
          className="support-chat-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setChatModalOpen(false);
          }}
        >
          <section
            className="support-chat-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="support-chat-title"
          >
            <button
              className="support-chat-modal-close"
              aria-label="Close support chat"
              onClick={() => setChatModalOpen(false)}
            >
              &times;
            </button>
            <div className="support-chat-modal-brand">
              <img src="/logos/motionforge-mark.png" alt="" />
              <span>MotionForge Support</span>
            </div>
            <h2 id="support-chat-title">Start a support chat</h2>
            <p className="support-chat-modal-intro">
              Support will arrive shortly. Kindly be patient and describe your
              issue briefly.
            </p>
            {error && <div className="support-error">{error}</div>}
            <label>
              Subject
              <input
                autoFocus
                value={subject}
                onChange={(event) => setSubject(event.target.value)}
                placeholder="What can we help with?"
              />
            </label>
            <label>
              Category
              <select
                value={category}
                onChange={(event) => setCategory(event.target.value)}
                required
              >
                <option value="" disabled>
                  Select a category
                </option>
                <option>Technical issue</option>
                <option>AI generation</option>
                <option>Account access</option>
                <option>Billing</option>
                <option>Privacy</option>
                <option>Other</option>
              </select>
            </label>
            <label>
              Details
              <textarea
                rows={5}
                value={message}
                onChange={(event) => setMessage(event.target.value)}
                placeholder="Describe the issue and what you expected to happen."
              />
            </label>
            <button
              className="support-chat-submit"
              disabled={busy || !subject.trim() || !category || !message.trim()}
              onClick={create}
            >
              {busy ? "Submitting..." : "Submit support chat"}
            </button>
          </section>
        </div>
      )}
    </section>
  );
}

function SupportPage({
  isLoggedIn,
  onLogin,
}: {
  isLoggedIn: boolean;
  onLogin: () => void;
}) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [staff, setStaff] = useState(false);
  const [canManage, setCanManage] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("Technical issue");
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false);
  const selected =
    selectedId === "__new__"
      ? undefined
      : tickets.find((ticket) => ticket.id === selectedId) || tickets[0];
  const loadTickets = async () => {
    const response = await fetch("/api/support/tickets");
    const payload = await response.json();
    if (!response.ok)
      throw new Error(payload.error || "Unable to load tickets.");
    setTickets(payload.tickets);
    setStaff(payload.staff);
    setCanManage(payload.canManage);
    setSelectedId((current) => current || payload.tickets[0]?.id || "");
  };

  useEffect(() => {
    if (!isLoggedIn) return;
    loadTickets().catch((failure) => setError((failure as Error).message));
  }, [isLoggedIn]);
  if (!isLoggedIn)
    return (
      <section className="support-login-gate">
        <span>MotionForge support</span>
        <h1>Help, without the runaround.</h1>
        <p>
          Sign in to create a private support ticket and follow every reply.
        </p>
        <button onClick={onLogin}>Sign in for support</button>
      </section>
    );

  const createTicket = async () => {
    setCreating(true);
    setError("");
    try {
      const response = await fetch("/api/support/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subject, category, message }),
      });
      const payload = await response.json();
      if (!response.ok)
        throw new Error(payload.error || "Ticket creation failed.");
      setSubject("");
      setMessage("");
      setSelectedId(payload.ticket.id);
      await loadTickets();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setCreating(false);
    }
  };
  const sendReply = async () => {
    if (!selected || !reply.trim()) return;
    setError("");
    const response = await fetch(
      `/api/support/tickets/${selected.id}/replies`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: reply }),
      },
    );
    const payload = await response.json();
    if (!response.ok) return setError(payload.error || "Reply failed.");
    setReply("");
    await loadTickets();
  };
  const updateTicket = async (updates: Record<string, string>) => {
    if (!selected || !canManage) return;
    const response = await fetch(`/api/support/tickets/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    const payload = await response.json();
    if (!response.ok) return setError(payload.error || "Update failed.");
    await loadTickets();
  };

  return (
    <section className="support-page">
      <header>
        <div>
          <span>Support desk</span>
          <h1>{staff ? "Ticket operations" : "How can we help?"}</h1>
          <p>
            {staff
              ? "Read the queue and respond to MotionForge creators."
              : "Send the team the details. Your tickets stay private to your account."}
          </p>
        </div>
        <b>{staff ? "Staff workspace" : "Private support"}</b>
      </header>
      {error && <div className="support-error">{error}</div>}
      <div className="support-layout">
        <aside>
          <div className="support-list-heading">
            <strong>{staff ? "All tickets" : "Your tickets"}</strong>
            <span>{tickets.length}</span>
          </div>
          {tickets.map((ticket) => (
            <button
              key={ticket.id}
              className={selected?.id === ticket.id ? "active" : ""}
              onClick={() => {
                setSelectedId(ticket.id);
                if (ticket.unreadNotifications) {
                  void markTicketNotificationRead(ticket.id);
                  setTickets((items) =>
                    items.map((entry) =>
                      entry.id === ticket.id
                        ? { ...entry, unreadNotifications: 0 }
                        : entry,
                    ),
                  );
                }
              }}
            >
              <span>
                <strong>
                  {ticket.subject}
                  {Boolean(ticket.unreadNotifications) && (
                    <b className="ticket-unread-count">
                      {ticket.unreadNotifications}
                    </b>
                  )}
                </strong>
                <small>{staff ? ticket.ownerEmail : ticket.category}</small>
              </span>
              <i>{ticket.status.replace("_", " ")}</i>
            </button>
          ))}
          {!tickets.length && <p>No tickets yet.</p>}
        </aside>
        <main>
          {selected ? (
            <>
              <header className="ticket-header">
                <div>
                  <small>
                    {selected.category} / {selected.id.slice(0, 8)}
                  </small>
                  <h2>{selected.subject}</h2>
                  <p>
                    {selected.ownerName} · {selected.ownerEmail}
                  </p>
                </div>
                {canManage && (
                  <div>
                    <select
                      value={selected.priority}
                      onChange={(event) =>
                        updateTicket({ priority: event.target.value })
                      }
                    >
                      {["low", "normal", "high", "urgent"].map((value) => (
                        <option key={value} value={value}>
                          {value}
                        </option>
                      ))}
                    </select>
                    <select
                      value={selected.status}
                      onChange={(event) =>
                        updateTicket({ status: event.target.value })
                      }
                    >
                      {["open", "in_progress", "resolved", "closed"].map(
                        (value) => (
                          <option key={value} value={value}>
                            {value.replace("_", " ")}
                          </option>
                        ),
                      )}
                    </select>
                  </div>
                )}
              </header>
              <div className="ticket-messages">
                {selected.messages.map((entry) => (
                  <article
                    key={entry.id}
                    className={entry.authorRole !== "user" ? "staff" : ""}
                  >
                    <header>
                      <strong>{entry.authorName}</strong>
                      <b>{entry.authorRole}</b>
                      <time>{new Date(entry.createdAt).toLocaleString()}</time>
                    </header>
                    <p>{entry.text}</p>
                  </article>
                ))}
              </div>
              <div className="ticket-reply">
                <textarea
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  placeholder={
                    staff ? "Reply as MotionForge support" : "Add more details"
                  }
                  rows={3}
                />
                <button onClick={sendReply} disabled={!reply.trim()}>
                  Send reply
                </button>
              </div>
            </>
          ) : (
            <div className="ticket-create">
              <span>New request</span>
              <h2>Create a support ticket</h2>
              <label>
                Subject
                <input
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="What do you need help with?"
                />
              </label>
              <label>
                Category
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  <option>Technical issue</option>
                  <option>AI generation</option>
                  <option>Account access</option>
                  <option>Billing</option>
                  <option>Privacy</option>
                  <option>Other</option>
                </select>
              </label>
              <label>
                Details
                <textarea
                  value={message}
                  onChange={(event) => setMessage(event.target.value)}
                  rows={6}
                  placeholder="Tell us what happened and what you expected."
                />
              </label>
              <button onClick={createTicket} disabled={creating}>
                {creating ? "Creating..." : "Create ticket"}
              </button>
            </div>
          )}
        </main>
      </div>
      {selected && !staff && (
        <button
          className="support-new-ticket"
          onClick={() => setSelectedId("__new__")}
        >
          New ticket
        </button>
      )}
    </section>
  );
}

function AdminSupportPage({ onBack }: { onBack: () => void }) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedId, setSelectedId] = useState(
    () => new URLSearchParams(window.location.search).get("ticket") || "",
  );
  const [filter, setFilter] = useState<"active" | "resolved" | "all">("active");
  const [reply, setReply] = useState("");
  const [error, setError] = useState("");
  const load = async () => {
    const response = await fetch("/api/support/tickets");
    const payload = await readApiJson(response);
    if (!response.ok)
      throw new Error(payload.error || "Unable to load support requests.");
    setTickets(payload.tickets || []);
    setSelectedId((current) => current || payload.tickets?.[0]?.id || "");
  };
  useEffect(() => {
    load().catch((failure) => setError((failure as Error).message));
  }, []);
  const visible = tickets.filter(
    (ticket) =>
      filter === "all" ||
      (filter === "resolved"
        ? ["resolved", "closed"].includes(ticket.status)
        : !["resolved", "closed"].includes(ticket.status)),
  );
  const selected = tickets.find((ticket) => ticket.id === selectedId);
  const update = async (changes: Record<string, string>) => {
    if (!selected) return;
    const response = await fetch(`/api/support/tickets/${selected.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(changes),
    });
    const payload = await readApiJson(response);
    if (!response.ok) return setError(payload.error || "Ticket update failed.");
    setTickets((items) =>
      items.map((ticket) =>
        ticket.id === selected.id ? payload.ticket : ticket,
      ),
    );
  };
  const send = async () => {
    if (!selected || !reply.trim()) return;
    const response = await fetch(
      `/api/support/tickets/${selected.id}/replies`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: reply }),
      },
    );
    const payload = await readApiJson(response);
    if (!response.ok) return setError(payload.error || "Reply failed.");
    setReply("");
    await load();
  };
  return (
    <section className="admin-support-page">
      <header>
        <div>
          <button onClick={onBack}>Back to Admin</button>
          <span>Admin support</span>
          <h1>Support requests</h1>
          <p>
            Review every private request, reply to creators, and close completed
            work.
          </p>
        </div>
        <div className="admin-support-count">
          <strong>
            {
              tickets.filter(
                (ticket) => !["resolved", "closed"].includes(ticket.status),
              ).length
            }
          </strong>
          <span>Active tickets</span>
        </div>
      </header>
      {error && <div className="admin-error">{error}</div>}
      <nav>
        {(["active", "resolved", "all"] as const).map((value) => (
          <button
            key={value}
            className={filter === value ? "active" : ""}
            onClick={() => setFilter(value)}
          >
            {value}
          </button>
        ))}
      </nav>
      <div className="admin-support-layout">
        <aside>
          {visible.map((ticket) => (
            <button
              key={ticket.id}
              className={selected?.id === ticket.id ? "active" : ""}
              onClick={() => {
                setSelectedId(ticket.id);
                window.history.replaceState(
                  {},
                  "",
                  `/admin/support?ticket=${encodeURIComponent(ticket.id)}`,
                );
              }}
            >
              <span>
                <strong>{ticket.subject}</strong>
                <small>
                  {ticket.ownerName} / {ticket.ownerEmail}
                </small>
              </span>
              <i className={ticket.priority}>{ticket.priority}</i>
            </button>
          ))}
          {!visible.length && <p>No tickets in this view.</p>}
        </aside>
        <main>
          {selected ? (
            <>
              <header className="ticket-header">
                <div>
                  <small>
                    {selected.category} / {selected.id.slice(0, 8)}
                  </small>
                  <h2>{selected.subject}</h2>
                  <p>
                    {selected.ownerName} · {selected.ownerEmail}
                  </p>
                </div>
                <div>
                  <select
                    value={selected.priority}
                    onChange={(event) =>
                      update({ priority: event.target.value })
                    }
                  >
                    {["low", "normal", "high", "urgent"].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                  <select
                    value={selected.status}
                    onChange={(event) => update({ status: event.target.value })}
                  >
                    {["open", "in_progress", "resolved", "closed"].map(
                      (value) => (
                        <option key={value} value={value}>
                          {value.replace("_", " ")}
                        </option>
                      ),
                    )}
                  </select>
                  <button
                    onClick={() => {
                      const subject = window.prompt(
                        "Rename ticket",
                        selected.subject,
                      );
                      if (subject) void update({ subject });
                    }}
                  >
                    Rename
                  </button>
                  {["resolved", "closed"].includes(selected.status) ? (
                    <button
                      className="reopen-ticket"
                      onClick={() => update({ status: "open" })}
                    >
                      Reopen
                    </button>
                  ) : (
                    <button
                      className="close-ticket"
                      onClick={() => update({ status: "closed" })}
                    >
                      Close
                    </button>
                  )}
                </div>
              </header>
              <div className="ticket-messages">
                {selected.messages.map((entry) => (
                  <article
                    key={entry.id}
                    className={entry.authorRole !== "user" ? "staff" : ""}
                  >
                    <header>
                      {entry.authorRole !== "user" && (
                        <img
                          className="ticket-support-logo"
                          src="/logos/motionforge-mark.png"
                          alt=""
                        />
                      )}
                      <strong>{entry.authorName}</strong>
                      <b>{entry.authorRole}</b>
                      <time>{new Date(entry.createdAt).toLocaleString()}</time>
                    </header>
                    <p>{entry.text}</p>
                  </article>
                ))}
              </div>
              <div className="ticket-reply">
                <textarea
                  rows={3}
                  value={reply}
                  onChange={(event) => setReply(event.target.value)}
                  placeholder="Reply as MotionForge Support"
                />
                <button disabled={!reply.trim()} onClick={send}>
                  Send reply
                </button>
              </div>
            </>
          ) : (
            <div className="support-empty">Select a support request.</div>
          )}
        </main>
      </div>
    </section>
  );
}

type AdminOverview = {
  administrator: string;
  viewer: { role: string; canManageRoles: boolean };
  stats: {
    accounts: number;
    verifiedAccounts: number;
    activeSessions: number;
    generatedVideos: number;
  };
  services: {
    googleAuth: boolean;
    geminiVideo: boolean;
    promptEngine: boolean;
  };
  runtime: {
    uptimeSeconds: number;
    memoryMb: number;
    activeGenerations: number;
    rateLimitBuckets: number;
    oauthHandoffs: number;
    cachedVideos: number;
    supportTickets: number;
  };
  users: Array<{
    id: string;
    name: string;
    email: string;
    provider: string;
    emailVerified: boolean;
    role: string;
    audience: string;
    createdAt: string | null;
    activeSessions: number;
  }>;
  generatedAt: string;
};

function AdminPanel({
  hasAccess,
  onLogin,
  onHome,
  onSupport,
}: {
  hasAccess: boolean;
  onLogin: () => void;
  onHome: () => void;
  onSupport: () => void;
}) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [error, setError] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [restartingRuntime, setRestartingRuntime] = useState(false);
  const [runtimeNotice, setRuntimeNotice] = useState("");

  useEffect(() => {
    if (!hasAccess) return;
    const controller = new AbortController();
    fetch("/api/admin/overview", { signal: controller.signal })
      .then(async (response) => {
        const payload = await readApiJson(response);
        if (!response.ok)
          throw new Error(payload.error || "Unable to load the admin console.");
        setOverview(payload);
      })
      .catch((failure) => {
        if ((failure as Error).name !== "AbortError")
          setError((failure as Error).message);
      });
    return () => controller.abort();
  }, [hasAccess]);

  if (!hasAccess)
    return (
      <section className="admin-access-gate">
        <div className="admin-login-panel">
          <img src="/logos/motionforge-mark.png" alt="" />
          <span>Secure admin portal</span>
          <h1>Sign in to MotionForge Admin</h1>
          <p>
            Restricted to the verified Owner and explicitly assigned Admin
            accounts.
          </p>
          <button
            className="admin-google-login"
            onClick={() => {
              window.location.href = "/api/auth/google?mode=login";
            }}
          >
            <b>G</b>Continue with Google
          </button>
          <button className="admin-email-login" onClick={onLogin}>
            Use email and password
          </button>
          <small>Primary owner: set by ADMIN_EMAIL on the server</small>
          <button className="admin-return-home" onClick={onHome}>
            Return to MotionForge
          </button>
        </div>
      </section>
    );

  const cards = overview
    ? [
        ["Accounts", overview.stats.accounts, "Registered identities"],
        [
          "Verified",
          overview.stats.verifiedAccounts,
          "Google-verified accounts",
        ],
        ["Sessions", overview.stats.activeSessions, "Active this month"],
        ["Videos", overview.stats.generatedVideos, "Available this session"],
      ]
    : [];
  const visibleUsers =
    overview?.users.filter((user) =>
      `${user.name} ${user.email} ${user.role} ${user.provider}`
        .toLowerCase()
        .includes(userSearch.trim().toLowerCase()),
    ) || [];

  return (
    <section className="admin-console">
      <header className="admin-console-hero">
        <div>
          <span>Admin console</span>
          <h1>MotionForge Control Room</h1>
          <p>
            Account activity, generation capacity, and connected services in one
            private view.
          </p>
        </div>
        <div className="admin-identity">
          <i>A</i>
          <span>
            <strong>Primary administrator</strong>
            <small>
              {overview?.administrator || "Not configured"}
            </small>
          </span>
        </div>
      </header>
      <nav className="admin-console-nav" aria-label="Admin sections">
        <a href="#admin-overview">Overview</a>
        <a href="#admin-runtime">Performance</a>
        <a href="#admin-users">Users</a>
        <button onClick={onSupport}>Support Requests</button>
      </nav>
      {error && <div className="admin-error">{error}</div>}
      {!overview && !error && (
        <div className="admin-loading">
          <i />
          <span>Loading secure overview</span>
        </div>
      )}
      {overview && (
        <>
          <div className="admin-stat-grid" id="admin-overview">
            {cards.map(([label, value, detail]) => (
              <article key={String(label)}>
                <small>{label}</small>
                <strong>{value}</strong>
                <p>{detail}</p>
              </article>
            ))}
          </div>
          <div className="admin-detail-grid">
            <section>
              <header>
                <div>
                  <span>Live systems</span>
                  <h2>Service health</h2>
                </div>
                <b>Operational</b>
              </header>
              {Object.entries({
                "Google authentication": overview.services.googleAuth,
                "Gemini video engine": overview.services.geminiVideo,
                "AI prompt engine": overview.services.promptEngine,
              }).map(([label, online]) => (
                <div className="admin-service" key={label}>
                  <span>
                    <i className={online ? "online" : "offline"} />
                    {label}
                  </span>
                  <strong>{online ? "Ready" : "Needs setup"}</strong>
                </div>
              ))}
            </section>
            <section>
              <header>
                <div>
                  <span>Security</span>
                  <h2>Access boundary</h2>
                </div>
              </header>
              <p className="admin-security-copy">
                Administrator access is checked on every protected API request.
                User sessions and generated videos remain scoped to their
                account identity.
              </p>
              <div className="admin-security-row">
                <span>Role</span>
                <strong>Owner administrator</strong>
              </div>
              <div className="admin-security-row">
                <span>Last refreshed</span>
                <strong>
                  {new Date(overview.generatedAt).toLocaleTimeString([], {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </strong>
              </div>
            </section>
          </div>
          <section className="admin-runtime-section" id="admin-runtime">
            <header>
              <div>
                <span>Performance</span>
                <h2>Runtime health</h2>
                <p>
                  Only transient systems that can contribute to lag are reset.
                </p>
              </div>
              <button
                disabled={
                  restartingRuntime || overview.runtime.activeGenerations > 0
                }
                onClick={async () => {
                  setRestartingRuntime(true);
                  setError("");
                  setRuntimeNotice("");
                  try {
                    const response = await fetch("/api/admin/runtime/restart", {
                      method: "POST",
                    });
                    const payload = await readApiJson(response);
                    if (!response.ok)
                      throw new Error(
                        payload.error || "Runtime restart failed.",
                      );
                    setRuntimeNotice(payload.message);
                    const refreshed = await fetch("/api/admin/overview");
                    const refreshedPayload = await readApiJson(refreshed);
                    if (refreshed.ok) setOverview(refreshedPayload);
                  } catch (failure) {
                    setError((failure as Error).message);
                  } finally {
                    setRestartingRuntime(false);
                  }
                }}
              >
                {restartingRuntime
                  ? "Refreshing services..."
                  : overview.runtime.activeGenerations
                    ? "Generation in progress"
                    : "Restart lagging services"}
              </button>
            </header>
            <div className="admin-runtime-grid">
              {[
                [
                  "API uptime",
                  `${Math.floor(overview.runtime.uptimeSeconds / 60)} min`,
                ],
                ["Server memory", `${overview.runtime.memoryMb} MB`],
                ["AI generations", overview.runtime.activeGenerations],
                ["Request buckets", overview.runtime.rateLimitBuckets],
                ["OAuth handoffs", overview.runtime.oauthHandoffs],
                ["Cached videos", overview.runtime.cachedVideos],
                ["Support tickets", overview.runtime.supportTickets],
              ].map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            {runtimeNotice && (
              <p className="admin-runtime-notice">{runtimeNotice}</p>
            )}
            <small>
              The restart control is disabled during active generation to avoid
              interrupting creator work.
            </small>
          </section>
          <section className="admin-users-section" id="admin-users">
            <header>
              <div>
                <span>User directory</span>
                <h2>All users</h2>
                <p>
                  Account and session information available to administrators.
                </p>
              </div>
              <label>
                <span>Search users</span>
                <input
                  value={userSearch}
                  onChange={(event) => setUserSearch(event.target.value)}
                  placeholder="Search name, email, or role"
                />
              </label>
            </header>
            <div className="admin-users-table-wrap">
              <table className="admin-users-table">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Provider</th>
                    <th>Verification</th>
                    <th>Audience</th>
                    <th>Sessions</th>
                    <th>Joined</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((user) => (
                    <tr key={user.id}>
                      <td>
                        <div className="admin-user-cell">
                          <i>{user.name.charAt(0).toUpperCase()}</i>
                          <span>
                            <strong>{user.name}</strong>
                            <small>{user.email}</small>
                            <em>{user.id}</em>
                          </span>
                        </div>
                      </td>
                      <td>
                        {user.role === "owner" ? (
                          <b className="admin-role owner">Owner</b>
                        ) : (
                          <select
                            className="admin-role-select"
                            value={user.role}
                            disabled={!overview.viewer.canManageRoles}
                            onChange={async (event) => {
                              const role = event.target.value;
                              const response = await fetch(
                                `/api/admin/users/${user.id}/role`,
                                {
                                  method: "PATCH",
                                  headers: {
                                    "Content-Type": "application/json",
                                  },
                                  body: JSON.stringify({ role }),
                                },
                              );
                              const payload = await response.json();
                              if (!response.ok)
                                return setError(
                                  payload.error || "Role update failed.",
                                );
                              setError("");
                              setOverview((current) =>
                                current
                                  ? {
                                      ...current,
                                      users: current.users.map((entry) =>
                                        entry.id === user.id
                                          ? { ...entry, role }
                                          : entry,
                                      ),
                                    }
                                  : current,
                              );
                            }}
                          >
                            {["user", "moderator", "admin"].map((role) => (
                              <option key={role} value={role}>
                                {role.charAt(0).toUpperCase() + role.slice(1)}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td>{user.provider}</td>
                      <td>
                        <span
                          className={
                            user.emailVerified
                              ? "admin-verified"
                              : "admin-unverified"
                          }
                        >
                          {user.emailVerified ? "Verified" : "Unverified"}
                        </span>
                      </td>
                      <td>{user.audience}</td>
                      <td>{user.activeSessions}</td>
                      <td>
                        {user.createdAt
                          ? new Date(user.createdAt).toLocaleDateString()
                          : "Legacy"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!visibleUsers.length && (
                <div className="admin-users-empty">
                  No users match this search.
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </section>
  );
}

const HERO_SHOWCASE_VIDEOS = [
  {
    id: "cinema",
    type: "match-cut" as const,
    topic: "cinema",
    anchorWord: "match cut",
    name: "Cinema Match Cut",
    short: "Cinema",
    dot: "#FFE500",
    badge: "Reels / Shorts",
    tagline: "Kinetic match cut",
    headline: "Typography that cuts on motion",
  },
  {
    id: "map",
    type: "map" as const,
    name: "2.5D Map Reveal",
    short: "Map",
    dot: "#00C8F0",
    badge: "Cinematic geo",
    tagline: "Geo landmass engine",
    headline: "Authentic vector territory reveal",
  },
  {
    id: "vox",
    type: "match-cut" as const,
    topic: "vox",
    anchorWord: "match cut",
    name: "Vox Kinetic Typography",
    short: "Vox",
    dot: "#FA4D3D",
    badge: "Documentary",
    tagline: "Investigative motion",
    headline: "The graphic cut illusion",
  },
  {
    id: "cosmos",
    type: "match-cut" as const,
    topic: "cosmos",
    anchorWord: "event horizon",
    name: "Cosmos Horizon",
    short: "Cosmos",
    dot: "#8B7CFF",
    badge: "Deep space",
    tagline: "Continuous camera",
    headline: "At the event horizon",
  },
];

function HeroVideoPreview({ onTemplates }: { onTemplates?: () => void }) {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [aspect, setAspect] = useState<"9:16" | "16:9">("16:9");
  const [frame, setFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(true);
  const audioRef = useRef<HTMLAudioElement>(null);
  const frameRef = useRef(0);

  const activeItem = HERO_SHOWCASE_VIDEOS[selectedIdx] || HERO_SHOWCASE_VIDEOS[0];
  const maxFrames = activeItem.type === "map" ? 150 : DURATION_FRAMES;
  const hasVoice = activeItem.type === "match-cut";
  const clipFps = activeItem.type === "map" ? 30 : FPS;

  useEffect(() => {
    if (!isPlaying) return;
    let startedAt = performance.now() - (frameRef.current / clipFps) * 1000;
    let requestId = 0;
    let last = frameRef.current;
    const tick = (now: number) => {
      // While the soundtrack plays, its clock drives the picture so every hit stays on its cut.
      const heard = hasVoice ? audioClockFrame(audioRef.current) : null;
      let next = Math.floor(((now - startedAt) / 1000) * clipFps) % maxFrames;
      if (heard !== null) {
        next = heard;
        startedAt = now - (heard / clipFps) * 1000;
      }
      if (next !== last) {
        last = next;
        frameRef.current = next;
        setFrame(next);
      }
      requestId = window.requestAnimationFrame(tick);
    };
    requestId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(requestId);
  }, [isPlaying, maxFrames, selectedIdx, clipFps, hasVoice]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!isPlaying || isMuted || !hasVoice) {
      audio.pause();
      return;
    }
    audio.muted = false;
    audio.currentTime = Math.min(frameRef.current, DURATION_FRAMES - 1) / clipFps;
    audio.play().catch(() => {});
  }, [isPlaying, isMuted, hasVoice, selectedIdx, clipFps]);

  const selectClip = (idx: number) => {
    frameRef.current = 0;
    setFrame(0);
    setSelectedIdx(idx);
    setIsPlaying(true);
  };

  return (
    <section className="hf-showcase" aria-label="Live template preview">
      <audio ref={audioRef} src="/sfx/match_cut_reference.wav" preload="auto" loop />
      <div className={`hf-screen ${aspect === "9:16" ? "is-portrait" : ""}`}>
        <div className="hf-screen-media" key={`${activeItem.id}-${aspect}`}>
          <div className="hf-screen-frame" style={{ aspectRatio: aspect === "9:16" ? "9 / 16" : "16 / 9" }}>
            {activeItem.type === "map" ? (
              <MapAnimation
                frame={frame}
                personName="Your Name"
                personRole="Your role"
                personImage="/asset/map-default-person.png"
                stateId="madhya-pradesh"
                theme="blue"
                aspect={aspect}
                style={{ position: "absolute", inset: 0 }}
              />
            ) : (
              <MatchCutAnimation
                frame={frame}
                phrase={activeItem.topic}
                topic={activeItem.topic}
                anchorWord={activeItem.anchorWord}
                aspect={aspect}
              />
            )}
          </div>
        </div>
        <button
          type="button"
          className="hf-stage-hit"
          onClick={() => setIsPlaying((value) => !value)}
          aria-label={isPlaying ? "Pause animation" : "Play animation"}
        />

        <div className="hf-screen-top">
          <span className="hf-screen-title">
            <span className="dot" style={{ "--dot": activeItem.dot } as React.CSSProperties} />
            {activeItem.name}
            <span className="dim">{activeItem.badge}</span>
          </span>
          <div className="hf-segmented glass" role="group" aria-label="Frame format">
            {(["16:9", "9:16"] as const).map((value) => (
              <button
                key={value}
                type="button"
                className={aspect === value ? "active" : ""}
                aria-pressed={aspect === value}
                onClick={() => setAspect(value)}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <div className="hf-screen-bottom">
          <div className="hf-scene-tabs" role="tablist" aria-label="Showcase scenes">
            {HERO_SHOWCASE_VIDEOS.map((clip, idx) => (
              <button
                key={clip.id}
                type="button"
                role="tab"
                aria-selected={idx === selectedIdx}
                className={idx === selectedIdx ? "active" : ""}
                onClick={() => selectClip(idx)}
              >
                <span className="dot" style={{ "--dot": clip.dot } as React.CSSProperties} />
                {clip.short}
              </button>
            ))}
          </div>
          <div className="hf-screen-controls">
            {hasVoice && (
              <button
                type="button"
                className="hf-glass"
                onClick={() => setIsMuted((value) => !value)}
                aria-pressed={!isMuted}
              >
                {isMuted ? "Sound off" : "Sound on"}
              </button>
            )}
            <button
              type="button"
              className="hf-glass round"
              onClick={() => setIsPlaying((value) => !value)}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? "❚❚" : "▶"}
            </button>
            <button type="button" className="hf-glass cta" onClick={onTemplates}>
              Use this template →
            </button>
          </div>
        </div>
        <div className="hf-progress" aria-hidden="true">
          <i style={{ width: `${(frame / Math.max(1, maxFrames - 1)) * 100}%` }} />
        </div>
      </div>
    </section>
  );
}

const HOME_FEATURED_IDS = [
  "match-cut-animation",
  "poster-cutout",
  "news-clipping",
  "photo-annotate",
  "search-typing",
  "map-reveal-animation",
];

const HOME_SUGGESTIONS = [
  "Countdown for a Friday product drop",
  "Bold kinetic hook for a reel",
  "Lower third for a podcast guest",
];

function HomePage({
  prompt,
  setPrompt,
  onTemplates,
  onStudio,
  onOpenTemplate,
}: {
  prompt: string;
  setPrompt: (value: string) => void;
  onTemplates: () => void;
  onStudio: () => void;
  onOpenTemplate: (id: string) => void;
}) {
  const featured = HOME_FEATURED_IDS.map((id) =>
    motionTemplates.find((template) => template.id === id),
  ).filter((template): template is (typeof motionTemplates)[number] => Boolean(template));

  return (
    <>
      <section className="hf-hero">
        <h1>
          Motion graphics, <span className="hf-accent-text">directed</span> by you
        </h1>
        <p className="hf-lede">
          Start from match cuts, map reveals, kinetic type and more. Change the
          words, drop in your footage, and export an MP4 — no timeline required.
        </p>
        <div className="hf-cta-row">
          <button type="button" className="hf-btn lg" onClick={onTemplates}>
            Browse templates →
          </button>
          {AI_ENABLED && (
            <button type="button" className="hf-btn lg ghost" onClick={onStudio}>
              Try MotionForge AI
            </button>
          )}
        </div>
        <p className="hf-proof hf-proof-note">
          <span>{motionTemplates.length} motion templates</span>
          <span className="sep" aria-hidden="true" />
          <span>MP4 export in your browser</span>
        </p>
      </section>

      <p className="hf-strip" aria-label="Made for">
        <span>Reels</span>
        <span>Shorts</span>
        <span>TikTok</span>
        <span>YouTube</span>
        <span>LinkedIn</span>
        <span>Podcasts</span>
      </p>

      <section className="hf-section">
        <div className="hf-section-head">
          <h2 className="hf-two-tone">
            Start with a feeling
            <span>Every template is a starting point</span>
          </h2>
          <p>
            Pick a motion recipe, type your words, and watch it update live.
            Upload a photo or clip where a template uses footage.
          </p>
        </div>
        <div className="hf-feature-grid">
          {featured.map((template) => (
            <button
              key={template.id}
              type="button"
              className="hf-card"
              onClick={() => onOpenTemplate(template.id)}
              aria-label={`Customize ${template.name}`}
            >
              <div className="hf-card-media">
                <TemplatePreview templateId={template.id} />
              </div>
              <div className="hf-card-body">
                <small>
                  {template.category} · {template.duration.split(" · ")[0]}
                </small>
                <strong>{template.name}</strong>
                <p>{template.description}</p>
              </div>
            </button>
          ))}
        </div>
        <div className="hf-cta-row" style={{ marginTop: 28 }}>
          <button type="button" className="hf-btn ghost" onClick={onTemplates}>
            See all {motionTemplates.length} templates →
          </button>
        </div>
      </section>

      <section className="hf-section">
        <div className="hf-section-head">
          <h2 className="hf-two-tone">
            Three steps
            <span>from idea to MP4</span>
          </h2>
        </div>
        <div className="hf-steps">
          <div className="hf-step">
            <b>1</b>
            <h3>Pick a template</h3>
            <p>Match cuts, maps, counters, tickers, quotes — each tuned for vertical and landscape.</p>
          </div>
          <div className="hf-step">
            <b>2</b>
            <h3>Make it yours</h3>
            <p>Type your words, upload a reference image or clip, and preview every change instantly.</p>
          </div>
          <div className="hf-step">
            <b>3</b>
            <h3>Export</h3>
            <p>Render an MP4 right in the browser and post it straight to your channel.</p>
          </div>
        </div>
      </section>

      {AI_ENABLED && (
      <section className="hf-section">
        <div className="hf-section-head">
          <h2 className="hf-two-tone">
            Or just describe it
            <span>MotionForge AI drafts the motion</span>
          </h2>
        </div>
        <form
          className="hf-brief"
          onSubmit={(event) => {
            event.preventDefault();
            onStudio();
          }}
        >
          <label className="sr-only" htmlFor="home-brief">
            Describe your motion
          </label>
          <textarea
            id="home-brief"
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            rows={3}
            placeholder="A cinematic reveal for a new creative studio, warm light, slow push in…"
          />
          <div className="hf-brief-row">
            <div className="hf-suggestions">
              {HOME_SUGGESTIONS.map((suggestion) => (
                <button key={suggestion} type="button" onClick={() => setPrompt(suggestion)}>
                  {suggestion}
                </button>
              ))}
            </div>
            <button type="submit" className="hf-send" aria-label="Generate draft">
              ↑
            </button>
          </div>
        </form>
      </section>
      )}

      <section className="hf-final">
        <h2>
          Your next video <span>starts with one idea.</span>
        </h2>
        <p>Pick a template and have something worth posting in minutes.</p>
        <button type="button" className="hf-btn lg" onClick={onTemplates}>
          Browse templates →
        </button>
      </section>
    </>
  );
}

function TemplatesPage({
  selectedId,
  onSelect,
}: {
  selectedId: string;
  onSelect: (id: string, aspect: "9:16" | "16:9", customText: string) => void;
}) {
  const [filter, setFilter] = useState("All");
  const filters = ["All", ...templateGroups];
  const countFor = (item: string) =>
    item === "All"
      ? motionTemplates.length
      : motionTemplates.filter((template) => template.group === item).length;
  const visible = motionTemplates.filter(
    (template) => filter === "All" || template.group === filter,
  );
  return (
    <section className="page-width templates-page">
      <div className="page-heading">
        <div>
          <p className="kicker">Template library</p>
          <h1>Start with a template.</h1>
          <p>
            Pick a motion recipe, type your words, and preview it live before
            you export an MP4.
          </p>
        </div>
        <div className="template-count">
          {motionTemplates.length}
          <span>
            motion templates
            <br />
            ready to render
          </span>
        </div>
      </div>
      <div className="filter-row">
        {filters.map((item) => (
          <button
            key={item}
            className={filter === item ? "active" : ""}
            aria-pressed={filter === item}
            onClick={() => setFilter(item)}
          >
            {item}
            <small>{countFor(item)}</small>
          </button>
        ))}
      </div>
      <div className="template-gallery">
        {visible.map((template) => {
          const open = () => onSelect(template.id, "16:9", "");
          return (
            <article
              key={template.id}
              role="button"
              tabIndex={0}
              aria-label={`Customize ${template.name}`}
              className={
                selectedId === template.id
                  ? "gallery-card selected"
                  : "gallery-card"
              }
              onClick={open}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  open();
                }
              }}
            >
              <div
                className="gallery-art has-live-preview"
                style={{ "--accent": template.accent } as React.CSSProperties}
              >
                <TemplatePreview templateId={template.id} />
              </div>
              <div className="gallery-info">
                <span>
                  {template.badge} · {template.duration}
                </span>
                <h3>{template.name}</h3>
                <p>{template.description}</p>
                <button
                  type="button"
                  className="template-customize-button"
                  tabIndex={-1}
                >
                  Customize template ↗
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function StudioPage({
  template,
  prompt,
  setPrompt,
  headline,
  setHeadline,
  assetName,
  assetUrl,
  onAssetUpload,
  renderedVideoUrl,
  setRenderedVideoUrl,
  isRendering,
  renderReady,
  setRenderReady,
  onRender,
}: {
  template: (typeof motionTemplates)[number];
  prompt: string;
  setPrompt: (value: string) => void;
  headline: string;
  setHeadline: (value: string) => void;
  assetName: string;
  assetUrl: string;
  onAssetUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
  renderedVideoUrl: string;
  setRenderedVideoUrl: (value: string) => void;
  isRendering: boolean;
  renderReady: boolean;
  setRenderReady: (value: boolean) => void;
  onRender: () => void;
}) {
  if (template.id === "match-cut-animation")
    return <MatchCutAnimationStudio phrase={prompt} setPhrase={setPrompt} />;
  if (template.id === "map-reveal-animation")
    return <MapAnimationStudio />;
  return (
    <PromptMotionStudio
      template={template}
      prompt={prompt}
      setPrompt={setPrompt}
    />
  );
}

function PresetAssetInput({
  assetName,
  assetUrl,
  onAssetUpload,
}: {
  assetName: string;
  assetUrl: string;
  onAssetUpload: (event: React.ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <div className="preset-asset-bar">
      <div>
        <span className="kicker">Preset asset</span>
        <strong>{assetName}</strong>
      </div>
      <label className="light-button">
        {assetUrl ? "Replace image" : "Add image"}
        <input
          className="sr-only"
          type="file"
          accept="image/*"
          onChange={onAssetUpload}
        />
      </label>
      {assetUrl && <img src={assetUrl} alt="Selected preset asset preview" />}
    </div>
  );
}

function RendersPage({
  jobs,
  onStudio,
}: {
  jobs: RenderJob[];
  onStudio: () => void;
}) {
  return (
    <section className="page-width renders-page">
      <div className="page-heading">
        <div>
          <p className="kicker">Render queue</p>
          <h1>Ready when you are.</h1>
          <p>
            Every preview and export in one quiet place. Start another from the
            studio.
          </p>
        </div>
        <button className="dark-button" onClick={onStudio}>
          New render ↗
        </button>
      </div>
      {jobs.length === 0 ? (
        <div className="empty-renders">
          <span>✦</span>
          <h2>No renders yet.</h2>
          <p>Your next little world will show up here.</p>
          <button className="under-button" onClick={onStudio}>
            Open the studio →
          </button>
        </div>
      ) : (
        <div className="render-list">
          {jobs.map((job) => (
            <article className="render-job" key={job.id}>
              <div className="render-thumbnail">
                <div className="render-thumbnail-paper">
                  <span>{job.template}</span>
                </div>
              </div>
              <div className="render-details">
                <div className="render-job-top">
                  <div>
                    <span className="render-status">
                      {job.status === "complete"
                        ? "Complete"
                        : `Rendering ${job.progress}%`}
                    </span>
                    <h2>{job.title}</h2>
                    <p>{job.template} · 9:16 · 1080 × 1920</p>
                  </div>
                  <time>{job.time}</time>
                </div>
                {job.status === "rendering" ? (
                  <div className="render-progress">
                    <i style={{ width: `${job.progress}%` }} />
                    <span>{job.progress}%</span>
                  </div>
                ) : (
                  <div className="render-complete">
                    <span>✓ Export ready</span>
                    <button className="light-button">Download MP4 ↓</button>
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function MatchCutAnimationStudio({
  phrase,
  setPhrase,
}: {
  phrase: string;
  setPhrase: (value: string) => void;
}) {
  const [frame, setFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isVoiced, setIsVoiced] = useState(true);
  const [format, setFormat] = useState<"9:16" | "16:9">("9:16");
  const [selectedTopic, setSelectedTopic] = useState("cinema");
  const [anchorWord, setAnchorWord] = useState("match cut");
  const renderNavigationRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement>(null);

  useEffect(() => {
    if (!isPlaying) return;
    let startedAt = performance.now() - (frame / FPS) * 1000;
    let requestId = 0;
    const tick = (now: number) => {
      const heard = audioClockFrame(audioRef.current);
      if (heard !== null) startedAt = now - (heard / FPS) * 1000;
      const nextFrame = heard ?? Math.floor(((now - startedAt) / 1000) * FPS);
      if (nextFrame >= DURATION_FRAMES) {
        setFrame(DURATION_FRAMES - 1);
        setIsPlaying(false);
        if (audioRef.current) audioRef.current.pause();
        return;
      }
      setFrame(nextFrame);
      requestId = window.requestAnimationFrame(tick);
    };
    requestId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(requestId);
  }, [isPlaying]);

  // Audio voice control (only triggers on play/pause or voice toggle, never per frame tick)
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlaying && isVoiced) {
      audio.currentTime = Math.min(frame, DURATION_FRAMES - 1) / FPS;
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }, [isPlaying, isVoiced]);

  const togglePlayback = () => {
    if (!isPlaying && frame >= DURATION_FRAMES - 1) {
      setFrame(0);
      if (audioRef.current) audioRef.current.currentTime = 0;
    }
    setIsPlaying((playing) => !playing);
  };

  const toggleVoice = () => {
    setIsVoiced((prev) => !prev);
  };

  const handleTopicChange = (topicKey: string) => {
    setSelectedTopic(topicKey);
    if (topicKey === "cinema") setAnchorWord("match cut");
    else if (topicKey === "cosmos") setAnchorWord("event horizon");
    else if (topicKey === "brain") setAnchorWord("rewires itself");
    else if (topicKey === "history") setAnchorWord("true north");
    setPhrase(topicKey);
  };

  const openRenderPage = () => {
    if (renderNavigationRef.current) return;
    renderNavigationRef.current = true;
    window.sessionStorage.removeItem("motionforge-prompt-render");
    window.sessionStorage.setItem(
      "motionforge-match-cut-render",
      JSON.stringify({ phrase, aspect: format, topic: selectedTopic, anchorWord, isVoiced }),
    );
    window.history.pushState({}, "", "/render");
    window.dispatchEvent(new PopStateEvent("popstate"));
    window.setTimeout(() => {
      renderNavigationRef.current = false;
    }, 800);
  };

  return (
    <section className="match-cut-tool page-width typography-studio">
      <div className="match-cut-header">
        <div>
          <p className="kicker">Template / Invisible Match Cut Engine</p>
          <h1>Typography that cuts on motion.</h1>
          <p>
            An optical match-cut sequence with rotating editorial typography,
            yellow marker wipes, continuous camera drift, and micro-motion
            stabilization across scene boundaries.
          </p>
        </div>
        <div className="match-cut-badge">
          30 FPS
          <br />
          <span>{DURATION_FRAMES} frames · {(DURATION_FRAMES / FPS).toFixed(1)}s</span>
        </div>
      </div>
      <div className="typography-studio-layout">
        <aside className="match-cut-controls">
          {/* Format Selector */}
          <div className="format-control">
            <span>Frame format</span>
            <div className="segmented">
              <button
                className={format === "9:16" ? "active" : ""}
                onClick={() => setFormat("9:16")}
              >
                9:16
              </button>
              <button
                className={format === "16:9" ? "active" : ""}
                onClick={() => setFormat("16:9")}
              >
                16:9
              </button>
            </div>
            <small>
              {format === "9:16"
                ? "1080 × 1920 vertical (Reels/TikTok)"
                : "1920 × 1080 landscape (YouTube/Hero)"}
            </small>
          </div>

          {/* Topic / Reference Style Dropdown & Quick Selector */}
          <div className="control-section">
            <label className="tool-label" style={{ display: "block", marginBottom: "6px" }}>
              Choose reference text style
            </label>
            <select
              value={selectedTopic}
              onChange={(e) => handleTopicChange(e.target.value)}
              style={{
                width: "100%",
                background: "rgba(10, 16, 26, 0.9)",
                border: "1px solid rgba(0, 240, 255, 0.28)",
                borderRadius: "8px",
                color: "#ffffff",
                padding: "10px 14px",
                fontSize: "0.85rem",
                fontWeight: 600,
                outline: "none",
                cursor: "pointer",
                marginBottom: "10px"
              }}
            >
              <option value="cinema">🎬 Vox Editorial (Cinema & Match Cuts)</option>
              <option value="vox">⚡ Vox Kinetic Journalism (Fast Drift)</option>
              <option value="cosmos">🌌 Cosmos & Deep Space Horizon</option>
              <option value="brain">🧠 Neuroscience & Cognitive Psychology</option>
              <option value="history">📜 History & Ancient Archeological Secrets</option>
            </select>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "6px" }}>
              <button
                type="button"
                className={`filter-button ${selectedTopic === "cinema" ? "active" : ""}`}
                style={{
                  padding: "6px 10px",
                  borderRadius: "6px",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  background: selectedTopic === "cinema" ? "rgba(0, 240, 255, 0.18)" : "rgba(14, 20, 30, 0.8)",
                  border: `1px solid ${selectedTopic === "cinema" ? "rgba(0, 240, 255, 0.4)" : "rgba(0, 240, 255, 0.12)"}`,
                  color: selectedTopic === "cinema" ? "#00f0ff" : "#94a3b8"
                }}
                onClick={() => handleTopicChange("cinema")}
              >
                🎬 Cinema
              </button>
              <button
                type="button"
                className={`filter-button ${selectedTopic === "vox" ? "active" : ""}`}
                style={{
                  padding: "6px 10px",
                  borderRadius: "6px",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  background: selectedTopic === "vox" ? "rgba(0, 240, 255, 0.18)" : "rgba(14, 20, 30, 0.8)",
                  border: `1px solid ${selectedTopic === "vox" ? "rgba(0, 240, 255, 0.4)" : "rgba(0, 240, 255, 0.12)"}`,
                  color: selectedTopic === "vox" ? "#00f0ff" : "#94a3b8"
                }}
                onClick={() => handleTopicChange("vox")}
              >
                ⚡ Vox Style
              </button>
              <button
                type="button"
                className={`filter-button ${selectedTopic === "cosmos" ? "active" : ""}`}
                style={{
                  padding: "6px 10px",
                  borderRadius: "6px",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  background: selectedTopic === "cosmos" ? "rgba(0, 240, 255, 0.18)" : "rgba(14, 20, 30, 0.8)",
                  border: `1px solid ${selectedTopic === "cosmos" ? "rgba(0, 240, 255, 0.4)" : "rgba(0, 240, 255, 0.12)"}`,
                  color: selectedTopic === "cosmos" ? "#00f0ff" : "#94a3b8"
                }}
                onClick={() => handleTopicChange("cosmos")}
              >
                🌌 Cosmos
              </button>
              <button
                type="button"
                className={`filter-button ${selectedTopic === "brain" ? "active" : ""}`}
                style={{
                  padding: "6px 10px",
                  borderRadius: "6px",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  background: selectedTopic === "brain" ? "rgba(0, 240, 255, 0.18)" : "rgba(14, 20, 30, 0.8)",
                  border: `1px solid ${selectedTopic === "brain" ? "rgba(0, 240, 255, 0.4)" : "rgba(0, 240, 255, 0.12)"}`,
                  color: selectedTopic === "brain" ? "#00f0ff" : "#94a3b8"
                }}
                onClick={() => handleTopicChange("brain")}
              >
                🧠 Psychology
              </button>
              <button
                type="button"
                className={`filter-button ${selectedTopic === "history" ? "active" : ""}`}
                style={{
                  padding: "6px 10px",
                  borderRadius: "6px",
                  fontSize: "0.72rem",
                  fontWeight: 700,
                  background: selectedTopic === "history" ? "rgba(0, 240, 255, 0.18)" : "rgba(14, 20, 30, 0.8)",
                  border: `1px solid ${selectedTopic === "history" ? "rgba(0, 240, 255, 0.4)" : "rgba(0, 240, 255, 0.12)"}`,
                  color: selectedTopic === "history" ? "#00f0ff" : "#94a3b8",
                  gridColumn: "span 2"
                }}
                onClick={() => handleTopicChange("history")}
              >
                📜 History
              </button>
            </div>
          </div>

          {/* Anchor Word Input */}
          <label className="tool-label">
            Anchor Word / Phrase Focus
            <input
              value={anchorWord}
              onChange={(event) => setAnchorWord(event.target.value)}
              placeholder="e.g. match cut, true north..."
              maxLength={32}
            />
          </label>

          {/* Custom Story / Sentences Input */}
          <label className="tool-label">
            Custom Narrative Lines (Optional)
            <textarea
              rows={3}
              value={['cinema', 'cosmos', 'brain', 'history'].includes(phrase) ? '' : phrase}
              onChange={(event) => setPhrase(event.target.value)}
              placeholder="Enter custom lines (1 line per cut)..."
              style={{
                width: "100%",
                background: "rgba(10, 16, 26, 0.8)",
                border: "1px solid rgba(0, 240, 255, 0.18)",
                borderRadius: "8px",
                color: "#ffffff",
                padding: "10px",
                fontSize: "0.85rem",
                resize: "vertical"
              }}
            />
          </label>

          {/* Render Specifications */}
          <div className="settings-card">
            <div className="settings-title">
              Match-Cut Specs <span>Continuous Cam</span>
            </div>
            <dl className="mca-spec">
              <div>
                <dt>Canvas</dt>
                <dd>{format === "9:16" ? "1080 × 1920" : "1920 × 1080"}</dd>
              </div>
              <div>
                <dt>Framerate</dt>
                <dd>30 FPS</dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>{DURATION_FRAMES} frames / {(DURATION_FRAMES / FPS).toFixed(1)}s</dd>
              </div>
              <div>
                <dt>Fonts</dt>
                <dd>Newsreader, Mono, Playfair, Sans</dd>
              </div>
            </dl>
          </div>

          {/* Voice Effect Narration Setting Box */}
          <div
            className="control-section"
            style={{
              background: isVoiced ? "rgba(0, 240, 255, 0.12)" : "rgba(10, 16, 26, 0.8)",
              border: `1.5px solid ${isVoiced ? "rgba(0, 240, 255, 0.45)" : "rgba(255, 255, 255, 0.1)"}`,
              borderRadius: "10px",
              padding: "12px 14px",
              marginBottom: "14px",
              boxShadow: isVoiced ? "0 0 16px rgba(0, 240, 255, 0.15)" : "none",
              transition: "all 0.3s ease"
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px" }}>
              <span style={{ fontSize: "0.82rem", fontWeight: 800, color: isVoiced ? "#00f0ff" : "#94a3b8" }}>
                🎙️ Voice Narration Effect
              </span>
              <button
                type="button"
                onClick={toggleVoice}
                style={{
                  background: isVoiced ? "linear-gradient(135deg, #00f0ff, #0284c7)" : "rgba(255, 255, 255, 0.1)",
                  color: isVoiced ? "#040608" : "#94a3b8",
                  border: "none",
                  borderRadius: "6px",
                  padding: "4px 10px",
                  fontSize: "0.72rem",
                  fontWeight: 800,
                  cursor: "pointer",
                  transition: "all 0.2s ease"
                }}
              >
                {isVoiced ? "🔊 ON" : "🔇 OFF"}
              </button>
            </div>
            <p style={{ fontSize: "0.72rem", color: "#94a3b8", margin: 0, lineHeight: 1.4 }}>
              Authentic documentary cinema voiceover narration + kinetic boundary transition SFX.
            </p>
          </div>

          <button className="dark-button full" onClick={openRenderPage}>
            Render & Export Video →
          </button>
        </aside>

        {/* Live Stage & Transport */}
        <div className="typography-preview-shell">
          <audio
            ref={audioRef}
            src="/sfx/match_cut_reference.wav"
            preload="auto"
          />
          <div className="match-cut-preview-top" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>
              Match Cut Animation / frame {String(frame).padStart(3, "0")} of {DURATION_FRAMES}
            </span>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <button
                type="button"
                onClick={toggleVoice}
                style={{
                  background: isVoiced ? "rgba(0, 240, 255, 0.25)" : "rgba(255, 255, 255, 0.08)",
                  border: `1px solid ${isVoiced ? "#00f0ff" : "rgba(255, 255, 255, 0.15)"}`,
                  color: isVoiced ? "#00f0ff" : "#94a3b8",
                  borderRadius: "4px",
                  padding: "2px 8px",
                  fontSize: "0.68rem",
                  fontWeight: 700,
                  cursor: "pointer"
                }}
              >
                {isVoiced ? "🔊 Voice: ON ılı" : "🔇 Voice Off"}
              </button>
              <span>{format} · {FPS} FPS · {selectedTopic.toUpperCase()}</span>
            </div>
          </div>
          <div
            className={`typography-stage ${format === "16:9" ? "is-landscape" : "is-portrait"}`}
            style={{
              position: "relative",
              borderRadius: "14px",
              overflow: "hidden",
              border: "1px solid rgba(0, 240, 255, 0.25)",
              boxShadow: "0 20px 60px rgba(0, 0, 0, 0.85)"
            }}
          >
            <MatchCutAnimation 
              frame={frame} 
              phrase={phrase} 
              topic={selectedTopic}
              anchorWord={anchorWord}
              aspect={format} 
            />
          </div>

          {/* Transport Controls */}
          <div className="mca-transport" style={{ display: "flex", alignItems: "center", gap: "12px", padding: "12px 18px", borderRadius: "12px", background: "rgba(10, 16, 26, 0.85)", border: "1px solid rgba(0, 240, 255, 0.15)", marginTop: "14px" }}>
            <button 
              className="preview-play" 
              onClick={togglePlayback} 
              aria-label={isPlaying ? "Pause" : "Play"}
              style={{ width: "36px", height: "36px", borderRadius: "8px", background: "linear-gradient(135deg, #00f0ff, #0284c7)", color: "#040608", fontWeight: 900, border: "none", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}
            >
              {isPlaying ? "Ⅱ" : "▶"}
            </button>
            <input
              aria-label="Animation frame slider"
              type="range"
              min="0"
              max={DURATION_FRAMES - 1}
              value={frame}
              onChange={(event) => {
                setIsPlaying(false);
                const newFrame = Number(event.target.value);
                setFrame(newFrame);
                if (audioRef.current) {
                  audioRef.current.currentTime = newFrame / FPS;
                }
              }}
              style={{ flex: 1, accentColor: "#00f0ff", cursor: "pointer" }}
            />
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <span style={{ fontSize: "0.75rem", color: "#94a3b8", fontWeight: 600 }}>Frame:</span>
              <input
                type="number"
                min="0"
                max={DURATION_FRAMES - 1}
                value={frame}
                onChange={(e) => {
                  setIsPlaying(false);
                  const parsed = parseInt(e.target.value, 10);
                  const val = isNaN(parsed) ? 0 : Math.max(0, Math.min(DURATION_FRAMES - 1, parsed));
                  setFrame(val);
                }}
                style={{
                  width: "56px",
                  padding: "4px 6px",
                  borderRadius: "6px",
                  background: "rgba(14, 20, 30, 0.9)",
                  border: "1px solid rgba(0, 240, 255, 0.3)",
                  color: "#00f0ff",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  textAlign: "center",
                  outline: "none"
                }}
              />
            </div>
            <output style={{ fontSize: "0.85rem", fontWeight: 700, color: "#ffffff", minWidth: "48px", textAlign: "right" }}>
              {(frame / FPS).toFixed(2)}s
            </output>
          </div>
          <div className="match-cut-note">
            Every frame is calculated in real-time, matching optical velocity, font rotation, and yellow marker wipes across transitions.
          </div>
        </div>
      </div>
    </section>
  );
}

function RenderRouter({ onBack }: { onBack: () => void }) {
  try {
    const saved = JSON.parse(
      window.sessionStorage.getItem("motionforge-ai-project") || "{}",
    ) as { project?: MotionProject };
    if (AI_ENABLED && saved.project && window.location.pathname === "/render/motionforge-ai")
      return <MotionAIRenderPage project={saved.project} onBack={onBack} />;
  } catch {
    /* use template render */
  }

  // The URL decides which editor opens; session storage only restores settings.
  const routeId = decodeURIComponent(
    window.location.pathname.replace(/^\/render\/?/, ""),
  );
  let promptRender: CanvasEditorConfig = {};
  try {
    promptRender = JSON.parse(
      window.sessionStorage.getItem("motionforge-prompt-render") || "{}",
    );
  } catch {
    /* start from template defaults */
  }
  const templateId =
    routeId || promptRender.templateId || "match-cut-animation";

  if (templateId === "map-reveal-animation") return <MapEditor onBack={onBack} />;
  if (templateId === "match-cut-animation")
    return <MatchCutEditor onBack={onBack} />;
  if (!findTemplate(templateId))
    return <MatchCutEditor onBack={onBack} />;
  return (
    <CanvasTemplateEditor
      key={templateId}
      config={
        promptRender.templateId === templateId
          ? promptRender
          : { templateId, aspect: promptRender.aspect }
      }
      onBack={onBack}
    />
  );
}

const FEATURE_ICONS: AppIconName[] = ["spark", "type", "templates", "history", "play", "download", "shield", "globe"];

function FeaturesPage({
  onCreate,
  onTemplates,
}: {
  onCreate: () => void;
  onTemplates: () => void;
}) {
  const items = [
    [
      "AI motion director",
      "Turn a written idea into a complete motion sequence.",
      "Describe the subject, pacing, visual style, and format. MotionForge plans scenes, selects motion recipes, and creates an editable result.",
    ],
    [
      "Conversational editing",
      "Revise motion by asking for a change.",
      "Speed up a camera push, replace a location, adjust color, shorten timing, or reshape typography without restarting the project.",
    ],
    [
      "Templates",
      "Begin with production-ready motion systems.",
      "Use focused templates for match cuts, product reveals, paper motion, typography, maps, and social formats.",
    ],
    [
      "Version history",
      "Keep every generated direction available.",
      "Each regeneration creates a new version, while Motion History keeps conversations separated and available to the signed-in account.",
    ],
    [
      "Editable previews",
      "Inspect the animation before exporting.",
      "Play, pause, scrub the timeline, review scene timing, and open generated work in the MotionForge studio.",
    ],
    [
      "Creative controls",
      "Direct format, duration, style, and output.",
      "Choose vertical, landscape, square, or social formats and tune the creative treatment from a focused inspector.",
    ],
  ];
  return (
    <section className="features-page">
      <header>
        <small>MotionForge features</small>
        <h1>From direction to motion.</h1>
        <p>
          One focused workspace for creating, revising, previewing, and
          exporting motion graphics.
        </p>
        <div>
          <button onClick={onCreate}>Create with AI</button>
          <button onClick={onTemplates}>Browse templates</button>
        </div>
      </header>
      <div className="features-list">
        {items.map(([label, title, description], index) => (
          <article key={label}>
            <span className="feature-icon">
              <AppIcon name={FEATURE_ICONS[index % FEATURE_ICONS.length]} size={34} />
            </span>
            <div>
              <small>{label}</small>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function PaymentPage({
  planName,
  isLoggedIn,
  onLogin,
  onBack,
  onNotice,
}: {
  planName: string;
  isLoggedIn: boolean;
  onLogin: () => void;
  onBack: () => void;
  onNotice: (message: string) => void;
}) {
  const plan =
    pricingPlans.find(
      (item) => item.name === planName && item.price !== "$0",
    ) || pricingPlans[1];
  const [billingName, setBillingName] = useState("");
  const [country, setCountry] = useState("India");
  const [paymentMethod, setPaymentMethod] = useState<"card" | "upi" | "wallet">(
    "card",
  );
  const continuePayment = () => {
    if (!isLoggedIn) return onLogin();
    if (!billingName.trim() || !country.trim())
      return onNotice("Enter your billing name and country.");
    onNotice(
      `${paymentMethod === "upi" ? "UPI" : paymentMethod.charAt(0).toUpperCase() + paymentMethod.slice(1)} checkout is not configured yet. No charge was made.`,
    );
  };
  return (
    <section className="payment-page">
      <button className="payment-back" onClick={onBack}>
        Back to pricing
      </button>
      <div className="payment-layout">
        <div className="payment-copy">
          <small>Secure checkout</small>
          <h1>Complete your MotionForge plan.</h1>
          <p>
            Your payment details should be handled only by a certified payment
            provider. MotionForge does not store raw card information.
          </p>
          <div className="payment-assurances">
            <span>Account-isolated workspace</span>
            <span>Cancel anytime</span>
            <span>No card data stored locally</span>
          </div>
        </div>
        <div className="payment-checkout">
          <header>
            <div>
              <small>Selected plan</small>
              <h2>{plan.name}</h2>
            </div>
            <strong>
              {plan.price}
              <small>/month</small>
            </strong>
          </header>
          <ul>
            {plan.features.map((feature) => (
              <li key={feature}>{feature}</li>
            ))}
          </ul>
          <label>
            Billing name
            <input
              value={billingName}
              onChange={(event) => setBillingName(event.target.value)}
              autoComplete="name"
              placeholder="Name on invoice"
              maxLength={80}
            />
          </label>
          <label>
            Billing country
            <input
              value={country}
              onChange={(event) => setCountry(event.target.value)}
              autoComplete="country-name"
              placeholder="Country"
              maxLength={80}
            />
          </label>
          <fieldset className="payment-methods">
            <legend>Payment method</legend>
            <button
              type="button"
              className={paymentMethod === "card" ? "active" : ""}
              aria-pressed={paymentMethod === "card"}
              onClick={() => setPaymentMethod("card")}
            >
              <b>Card</b>
              <small>Credit or debit</small>
            </button>
            <button
              type="button"
              className={paymentMethod === "upi" ? "active" : ""}
              aria-pressed={paymentMethod === "upi"}
              onClick={() => setPaymentMethod("upi")}
            >
              <b>UPI</b>
              <small>UPI application</small>
            </button>
            <button
              type="button"
              className={paymentMethod === "wallet" ? "active" : ""}
              aria-pressed={paymentMethod === "wallet"}
              onClick={() => setPaymentMethod("wallet")}
            >
              <b>Wallet</b>
              <small>Supported wallet</small>
            </button>
          </fieldset>
          <div className="payment-provider">
            <i>LOCK</i>
            <span>
              <strong>
                {paymentMethod === "upi"
                  ? "UPI"
                  : paymentMethod.charAt(0).toUpperCase() +
                    paymentMethod.slice(1)}{" "}
                provider checkout
              </strong>
              <small>
                Your payment details will be entered securely after continuing.
              </small>
            </span>
          </div>
          <button className="payment-submit" onClick={continuePayment}>
            {isLoggedIn ? `Continue with ${plan.price}` : "Log in to continue"}
          </button>
          <p className="payment-disclaimer">
            No payment will be attempted until a payment provider is configured.
          </p>
        </div>
      </div>
    </section>
  );
}

function PricingPage({
  onSelect,
}: {
  onSelect: (plan: (typeof pricingPlans)[number]) => void;
}) {
  return (
    <section className="page-width pricing-page">
      <div className="page-heading centered-heading">
        <p className="kicker">Simple pricing</p>
        <h1>More making. Less math.</h1>
        <p>Start free, then choose the room your ideas need.</p>
      </div>
      <div className="plans">
        {pricingPlans.map((plan) => (
          <article
            className={plan.featured ? "plan featured-plan" : "plan"}
            key={plan.name}
          >
            <span className="plan-label">{plan.name}</span>
            <strong>
              {plan.price}
              <small>{plan.price !== "$0" && "/ month"}</small>
            </strong>
            <p>{plan.description}</p>
            <ul>
              {plan.features.map((feature) => (
                <li key={feature}>+ {feature}</li>
              ))}
            </ul>
            <button
              className={
                plan.featured ? "dark-button full" : "light-button full"
              }
              onClick={() => onSelect(plan)}
            >
              {plan.price === "$0" ? "Start sketching" : "Choose plan"} ↗
            </button>
          </article>
        ))}
      </div>
    </section>
  );
}

function CustomersPage({ onTemplates }: { onTemplates: () => void }) {
  return (
    <section className="page-width customers-page">
      <div className="page-heading centered-heading">
        <p className="kicker">Made with MotionForge</p>
        <h1>Ideas look better in motion.</h1>
        <p>
          A few ways creators are using small, tactile moments to make their
          work stick.
        </p>
      </div>
      <div className="stories">
        <article className="story story-yellow">
          <span>01 / Sola</span>
          <h2>Launch day, but softer.</h2>
          <p>
            A product story built from one photograph, three folds, and a very
            good beat.
          </p>
        </article>
        <article className="story story-pink">
          <span>02 / Field notes</span>
          <h2>Every trip gets a title card.</h2>
          <p>
            Travel memories become little moving postcards with a human hand
            still visible.
          </p>
        </article>
        <article className="story story-mint">
          <span>03 / Noma</span>
          <h2>Make the data breathe.</h2>
          <p>
            Numbers stop shouting and start telling a story people can actually
            follow.
          </p>
        </article>
      </div>
      <div className="customers-cta">
        <p className="kicker">Your turn</p>
        <h2>
          Bring one image.
          <br />
          Leave with a world.
        </h2>
        <button className="dark-button" onClick={onTemplates}>
          Find a template ↗
        </button>
      </div>
    </section>
  );
}

function TutorialPage({
  onTemplates,
  onStudio,
}: {
  onTemplates: () => void;
  onStudio: () => void;
}) {
  const steps = [
    [
      "01",
      "Choose a template",
      "Open the library and pick a template: a match cut, a map reveal, a document, a timeline, a diagram and more.",
    ],
    [
      "02",
      "Add your text",
      "Type your own words into the fields. The preview updates as you type, in 9:16 and 16:9.",
    ],
    [
      "03",
      "Pick colours and a photo",
      "Choose one of the colour styles, and drop in a photo or clip where the template has a photo slot.",
    ],
    [
      "04",
      "Export the MP4",
      "The video renders inside your browser. Your photos and text are never uploaded or stored, and they are gone when you close the tab.",
    ],
  ];
  const aiSteps = [
    [
      "AI 01",
      "Describe the motion",
      "Open MotionForge AI and describe the subject, scene order, duration, aspect ratio, style, and any exact text or data that must be preserved.",
    ],
    [
      "AI 02",
      "Add references",
      "Attach images, logos, video, screenshots, or CSV data. Use Reference when you want MotionForge to analyze pacing, camera movement, typography, or composition.",
    ],
    [
      "AI 03",
      "Generate and preview",
      "MotionForge selects supported motion recipes, builds an animation specification, and renders an editable preview. Review the timeline and scene recipe below the preview.",
    ],
    [
      "AI 04",
      "Ask for changes",
      "Continue the conversation with precise revisions such as changing scene timing, camera speed, colors, copy, or style. Each result is preserved as a new version.",
    ],
    [
      "AI 05",
      "Compare versions",
      "Use the V1, V2, and V3 controls to compare generations without losing earlier work. Select the strongest direction before exporting.",
    ],
    [
      "AI 06",
      "Open and export",
      "Open Controls for project settings, then use Open in Studio or Download / Export to render the selected version.",
    ],
  ];
  return (
    <section className="page-width tutorial-page">
      <div className="page-heading centered-heading">
        <p className="kicker">MotionForge tutorial</p>
        <h1>From template to finished motion.</h1>
        <p>Four steps, all in your browser.</p>
      </div>
      <div className="tutorial-steps">
        {steps.map(([number, title, description]) => (
          <article className="tutorial-step" key={number}>
            <span>{number}</span>
            <div>
              <h2>{title}</h2>
              <p>{description}</p>
            </div>
          </article>
        ))}
      </div>
      <div className="tutorial-actions">
        <button className="dark-button" onClick={onTemplates}>
          Browse templates ↗
        </button>
        {AI_ENABLED && (
          <button className="light-button" onClick={onStudio}>
            Custom Motion
          </button>
        )}
      </div>
      {AI_ENABLED && (
      <div className="ai-tutorial-section" id="how-to-make">
        <div className="page-heading centered-heading">
          <p className="kicker">MotionForge AI tutorial</p>
          <h1>Describe, generate, and refine.</h1>
          <p>
            Use the AI Motion Director to turn a structured creative brief into
            a preview, then improve it through conversation.
          </p>
        </div>
        <div className="tutorial-steps">
          {aiSteps.map(([number, title, description]) => (
            <article className="tutorial-step" key={number}>
              <span>{number}</span>
              <div>
                <h2>{title}</h2>
                <p>{description}</p>
              </div>
            </article>
          ))}
        </div>
        <div className="tutorial-actions">
          <button className="dark-button" onClick={onStudio}>
            Open MotionForge AI
          </button>
        </div>
      </div>
      )}
    </section>
  );
}

function PromptTipsPage({ onCreate }: { onCreate: () => void }) {
  const examples = [
    {
      label: "Map zoom",
      prompt:
        "Create an 8-second vertical reel. Start from Earth, zoom into India, then Bangalore, reveal a founder, and finish on a growth graph. Cinematic style with crisp blue accents.",
    },
    {
      label: "Product reveal",
      prompt:
        "Reveal a matte-black wireless speaker in 10 seconds. Begin with macro detail shots, orbit around the product, highlight three features, then resolve on the logo and CTA.",
    },
    {
      label: "Kinetic type",
      prompt:
        "Animate the exact quote 'Ideas move people.' as bold kinetic typography. Use three rhythmic beats, high contrast, fast wipes, and a two-second final hold.",
    },
    {
      label: "Data story",
      prompt:
        "Turn the supplied CSV into a 12-second growth story. Preserve every label and number exactly, build bars from left to right, emphasize the peak, and end on the main insight.",
    },
  ];
  return (
    <section className="prompt-tips-page">
      <header>
        <div>
          <span>Prompt guide</span>
          <h1>Direct motion clearly.</h1>
          <p>
            Great prompts describe the sequence, timing, subject, and visual
            direction. MotionForge handles the animation specification and
            rendering.
          </p>
        </div>
        <button onClick={onCreate}>Create with AI</button>
      </header>
      <div className="prompt-formula">
        <strong>Subject</strong>
        <i>+</i>
        <strong>Scene order</strong>
        <i>+</i>
        <strong>Timing</strong>
        <i>+</i>
        <strong>Style</strong>
        <i>+</i>
        <strong>Exact details</strong>
      </div>
      <div className="prompt-tip-grid">
        <article>
          <small>01 / Sequence</small>
          <h2>Describe what happens in order.</h2>
          <p>
            Use phrases such as “start with,” “then,” “transition into,” and
            “finish on.” One clear action per scene produces stronger timing.
          </p>
        </article>
        <article>
          <small>02 / Constraints</small>
          <h2>State what must remain exact.</h2>
          <p>
            Call out exact words, numbers, names, colors, duration, aspect
            ratio, and anything the AI must not invent.
          </p>
        </article>
        <article>
          <small>03 / Motion</small>
          <h2>Name the movement you want.</h2>
          <p>
            Try camera push, map zoom, orbit, match cut, graph morph, fold
            reveal, parallax, or kinetic typography.
          </p>
        </article>
        <article>
          <small>04 / Revision</small>
          <h2>Change one thing at a time.</h2>
          <p>
            After generation, ask for precise changes such as “make scene two
            faster” or “change the accent to cyan.”
          </p>
        </article>
      </div>
      <div className="prompt-examples">
        <div>
          <span>Example prompts</span>
          <h2>Start from a working brief.</h2>
        </div>
        {examples.map((example) => (
          <article key={example.label}>
            <small>{example.label}</small>
            <p>{example.prompt}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

function AuthModal({
  mode,
  step,
  email,
  setEmail,
  password,
  setPassword,
  confirmPassword,
  setConfirmPassword,
  name,
  setName,
  captcha,
  setCaptcha,
  twoFactorCode,
  setTwoFactorCode,
  audience,
  setAudience,
  country,
  setCountry,
  organization,
  setOrganization,
  experienceLevel,
  setExperienceLevel,
  primaryGoal,
  setPrimaryGoal,
  question,
  error,
  submitting,
  onContinue,
  onClose,
  onSwitch,
  onGoogle,
  emailLocked,
}: {
  mode: AuthMode;
  step: AuthStep;
  email: string;
  setEmail: (value: string) => void;
  password: string;
  setPassword: (value: string) => void;
  confirmPassword: string;
  setConfirmPassword: (value: string) => void;
  name: string;
  setName: (value: string) => void;
  captcha: string;
  setCaptcha: (value: string) => void;
  twoFactorCode: string;
  setTwoFactorCode: (value: string) => void;
  audience: string;
  setAudience: (value: string) => void;
  country: string;
  setCountry: (value: string) => void;
  organization: string;
  setOrganization: (value: string) => void;
  experienceLevel: string;
  setExperienceLevel: (value: string) => void;
  primaryGoal: string;
  setPrimaryGoal: (value: string) => void;
  question: string;
  error: string;
  submitting: boolean;
  onContinue: () => void;
  onClose: () => void;
  onSwitch: () => void;
  onGoogle: () => void;
  emailLocked: boolean;
}) {
  const [showPassword, setShowPassword] = useState(false);
  const [countries, setCountries] = useState<
    Array<{ isoCode: string; name: string }>
  >([]);
  useEffect(() => {
    if (mode !== "signup") return;
    fetch("/api/geo/countries")
      .then((response) => response.json())
      .then((payload) => setCountries(payload.countries || []))
      .catch(() => setCountries([]));
  }, [mode]);
  const audienceOptions = [
    "Company / team",
    "Motion professional",
    "Video editor",
    "Graphic designer",
    "Content creator",
    "Student / learner",
  ];
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="auth-modal" onClick={(event) => event.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>
        <div className="auth-brand-lockup">
          <img src="/logos/motionforge-mark.png" alt="" />
          <strong>MotionForge</strong>
        </div>
        {step === "complete" ? (
          <div className="auth-success">
            <span>✓</span>
            <p className="kicker">Complete</p>
            <h2>Authentication successful</h2>
            <button className="dark-button full" onClick={onClose}>
              Continue
            </button>
          </div>
        ) : (
          <>
            <p className="kicker">
              {step === "credentials"
                ? mode === "login"
                  ? "Log in"
                  : "Sign up"
                : step === "audience"
                  ? "One quick question"
                  : step === "twofactor"
                    ? "Secure sign in"
                    : "Verification"}
            </p>
            <h2
              className={
                step === "credentials" && mode === "login"
                  ? "login-generation-title"
                  : ""
              }
            >
              {step === "credentials"
                ? mode === "login"
                  ? "Welcome back"
                  : "Create your account"
                : step === "captcha"
                  ? "Verify your account"
                  : step === "twofactor"
                    ? "Enter your 2FA code"
                    : step === "name"
                      ? "Enter your name"
                      : "Who is using MotionForge?"}
            </h2>
            {step === "credentials" && (
              <p className="auth-intro">
                {mode === "login"
                  ? "Log in to continue to MotionForge."
                  : "Start creating motion graphics with AI."}
              </p>
            )}
            {step === "credentials" && (
              <>
                <label>
                  Email / ID
                  <input
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    autoFocus
                    readOnly={emailLocked}
                  />
                  {emailLocked && (
                    <small className="verified-email-note">
                      Verified by Google
                    </small>
                  )}
                </label>
                <label>
                  Password
                  <span className="password-input">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder="Enter your password"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                    >
                      {showPassword ? "Hide" : "◉"}
                    </button>
                  </span>
                </label>
                {mode === "signup" && (
                  <label>
                    Confirm password
                    <input
                      type={showPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(event.target.value)
                      }
                      placeholder="Enter your password again"
                    />
                  </label>
                )}
              </>
            )}
            {step === "captcha" && (
              <>
                <div
                  className="captcha-card"
                  aria-label={`CAPTCHA code ${question}`}
                >
                  <span className="captcha-line line-one" />
                  <span className="captcha-line line-two" />
                  <strong>
                    {question.split("").map((character, index) => (
                      <i key={`${character}-${index}`}>{character}</i>
                    ))}
                  </strong>
                </div>
                <label>
                  Enter the code shown above
                  <input
                    value={captcha}
                    onChange={(event) => setCaptcha(event.target.value)}
                    placeholder="6-character code"
                    maxLength={6}
                    autoCapitalize="none"
                    spellCheck={false}
                    autoFocus
                  />
                </label>
              </>
            )}
            {step === "twofactor" && (
              <label>
                Authenticator code
                <input
                  value={twoFactorCode}
                  onChange={(event) =>
                    setTwoFactorCode(event.target.value.replace(/\D/g, ""))
                  }
                  placeholder="6-digit code"
                  inputMode="numeric"
                  maxLength={6}
                  autoComplete="one-time-code"
                  autoFocus
                />
              </label>
            )}
            {step === "name" && (
              <label>
                Full name
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Enter your full name"
                  autoFocus
                />
              </label>
            )}
            {step === "audience" && (
              <div className="signup-profile-fields">
                <div className="audience-options">
                  {audienceOptions.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={audience === option ? "active" : ""}
                      onClick={() => setAudience(option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
                <div className="signup-profile-grid">
                  <label>
                    Experience level
                    <select
                      value={experienceLevel}
                      onChange={(event) =>
                        setExperienceLevel(event.target.value)
                      }
                    >
                      <option value="">Select experience</option>
                      <option>Just starting</option>
                      <option>1-2 years</option>
                      <option>3-5 years</option>
                      <option>6+ years</option>
                    </select>
                  </label>
                  <label>
                    Country
                    <select
                      value={country}
                      onChange={(event) => setCountry(event.target.value)}
                    >
                      <option value="">Select country</option>
                      {countries.map((item) => (
                        <option key={item.isoCode} value={item.name}>
                          {item.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Primary goal
                  <select
                    value={primaryGoal}
                    onChange={(event) => setPrimaryGoal(event.target.value)}
                  >
                    <option value="">What do you want to create?</option>
                    <option>Social media motion</option>
                    <option>Product and brand videos</option>
                    <option>Data and map animations</option>
                    <option>Client and professional work</option>
                    <option>Learning motion design</option>
                    <option>Other creative work</option>
                  </select>
                </label>
                <label>
                  Organization <small>Optional</small>
                  <input
                    value={organization}
                    maxLength={100}
                    onChange={(event) => setOrganization(event.target.value)}
                    placeholder="Studio, company, or school"
                  />
                </label>
              </div>
            )}
            {error && <p className="form-error">{error}</p>}
            <button
              className="dark-button full"
              onClick={onContinue}
              disabled={submitting}
            >
              {submitting ? "Please wait..." : "Continue"}
            </button>
            {step === "credentials" && (
              <>
                <div className="auth-divider">
                  <span>or</span>
                </div>
                <button
                  type="button"
                  className="google-auth-button"
                  onClick={onGoogle}
                >
                  <i>G</i>
                  <span>Continue with Google</span>
                </button>
                <button className="auth-switch" onClick={onSwitch}>
                  {mode === "login" ? "Create an account" : "Log in instead"}
                </button>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default App;
