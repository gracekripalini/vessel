import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'

type ObservationAnswer = {
  question: string
  answer: string
}

type FollowUp = {
  id: string
  createdAt: string
  observations: ObservationAnswer[]
  suggestedStrengths: string[]
  activityNotes: string
  selectedStrengths: string[]
  customStrengths: string
  joyCheck: Record<string, boolean>
  finalStrengths: string[]
}

type ChildRecord = {
  id: string
  name: string
  grade: string
  notes: string
  createdAt: string
  followUps: FollowUp[]
}

type ParentShare = {
  token: string
  childId: string
  createdAt: string
  expiresAt: string
  maxViews: number
  views: number
  snapshot: {
    childName: string
    strengthsWithJoy: string[]
    latestJoyInsights: string[]
  }
}

type AppData = {
  children: ChildRecord[]
  parentShares: ParentShare[]
}

type PublicParentShare = Omit<ParentShare, 'createdAt'>

type EncryptedPayload = {
  iv: string
  ciphertext: string
}

type PromptPack = {
  id: string
  title: string
  ageBand: string
  observationAnswers: string[]
  activityNotes: string
}

type DiscoverySuggestion = {
  strength: string
  why: string
  nextActivity: string
  teacherPrompt: string
}

const STORAGE_KEY = 'wine-app-encrypted-data'
const SALT_KEY = 'wine-app-salt'
const PUBLIC_SHARES_KEY = 'wine-app-public-shares'
const BASE_STRENGTHS = [
  'high energy',
  'deep focus',
  'visual thinking',
  'high empathy',
  'curiosity',
  'strong memory',
  'pattern recognition',
  'creativity',
  'honesty',
  'attention to detail',
  'loves routines',
  'helper instinct',
  'sensory awareness',
]

const OBSERVATION_QUESTIONS = [
  'When does the child lose track of time?',
  'What activity do they choose when no one is watching?',
  'When have you seen them genuinely smile or laugh during learning?',
  'What do they ask for more time to do?',
]

const KEYWORD_MAP: Array<{ strength: string; keywords: string[] }> = [
  { strength: 'curiosity', keywords: ['question', 'why', 'explore', 'discover'] },
  { strength: 'deep focus', keywords: ['focus', 'quiet', 'long time', 'concentrate'] },
  { strength: 'creativity', keywords: ['draw', 'create', 'build', 'imagine', 'story'] },
  { strength: 'helper instinct', keywords: ['help', 'support', 'care', 'share'] },
  { strength: 'pattern recognition', keywords: ['pattern', 'sequence', 'logic', 'puzzle'] },
  { strength: 'visual thinking', keywords: ['diagram', 'visual', 'picture', 'color'] },
  { strength: 'high energy', keywords: ['move', 'active', 'running', 'energetic'] },
  { strength: 'strong memory', keywords: ['remember', 'recall', 'memorize'] },
  { strength: 'attention to detail', keywords: ['detail', 'precise', 'careful', 'accurate'] },
]

const PROMPT_PACKS: PromptPack[] = [
  {
    id: 'builder',
    title: 'Quiet Builder',
    ageBand: 'Ages 7-10',
    observationAnswers: [
      'Loses track of time when building models and fixing broken objects.',
      'Chooses blocks, design kits, and puzzle corners without reminders.',
      'Smiles when classmates ask for help assembling projects.',
      'Asks for more time to finish design details.',
    ],
    activityNotes:
      'When given a choice between writing and building a prototype, runs to prototype work. Eyes widen during hands-on making and spatial challenge tasks.',
  },
  {
    id: 'storyteller',
    title: 'Empathetic Storyteller',
    ageBand: 'Ages 8-12',
    observationAnswers: [
      'Loses track of time during journaling and dramatic reading.',
      'Chooses role-play and partner conversation activities.',
      'Laughs and lights up when turning lessons into characters and stories.',
      'Asks for more time to explain feelings in writing.',
    ],
    activityNotes:
      'Best part of day answer: "When I helped my friend explain her idea and we made a story." Responds strongly to empathy and communication tasks.',
  },
  {
    id: 'pattern-hunter',
    title: 'Pattern Hunter',
    ageBand: 'Ages 9-13',
    observationAnswers: [
      'Loses track of time during logic games and sequencing.',
      'Chooses math puzzles even during free choice.',
      'Smiles during pattern spotting and code-like activities.',
      'Asks for more time to solve challenge questions.',
    ],
    activityNotes:
      'During a split task choice, immediately picks puzzle solving over worksheet drills. Facial expression gets highly engaged with pattern and strategy work.',
  },
]

const utf8 = new TextEncoder()
const utf8Decoder = new TextDecoder()

const nowIso = () => new Date().toISOString()

const emptyData = (): AppData => ({ children: [], parentShares: [] })

function randomId() {
  return crypto.randomUUID()
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((b) => {
    binary += String.fromCharCode(b)
  })
  return btoa(binary)
}

function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const normalizedSalt = Uint8Array.from(salt)
  const keyMaterial = await crypto.subtle.importKey('raw', utf8.encode(password), 'PBKDF2', false, [
    'deriveKey',
  ])
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: normalizedSalt,
      iterations: 200000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function encryptData(key: CryptoKey, data: AppData): Promise<EncryptedPayload> {
  const iv = Uint8Array.from(crypto.getRandomValues(new Uint8Array(12)))
  const plaintext = utf8.encode(JSON.stringify(data))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext)
  return {
    iv: bytesToBase64(iv),
    ciphertext: bytesToBase64(new Uint8Array(encrypted)),
  }
}

async function decryptData(key: CryptoKey, payload: EncryptedPayload): Promise<AppData> {
  const iv = Uint8Array.from(base64ToBytes(payload.iv))
  const ciphertext = Uint8Array.from(base64ToBytes(payload.ciphertext))
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
  return JSON.parse(utf8Decoder.decode(decrypted))
}

function getOrCreateSalt() {
  const existing = localStorage.getItem(SALT_KEY)
  if (existing) return base64ToBytes(existing)
  const salt = crypto.getRandomValues(new Uint8Array(16))
  localStorage.setItem(SALT_KEY, bytesToBase64(salt))
  return salt
}

function normalizeText(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function suggestStrengths(answers: ObservationAnswer[], activityNotes: string): string[] {
  const joined = normalizeText(`${answers.map((a) => a.answer).join(' ')} ${activityNotes}`)
  if (!joined) return []

  const tokens = new Set(joined.split(' '))
  const hits = KEYWORD_MAP.filter((entry) =>
    entry.keywords.some((word) => {
      const normalizedWord = normalizeText(word)
      // Match both exact words and phrase fragments to be more forgiving.
      return joined.includes(normalizedWord) || tokens.has(normalizedWord)
    }),
  ).map((entry) => entry.strength)

  if (hits.length > 0) return Array.from(new Set(hits))
  // If teacher wrote meaningful notes but no keyword matched, show starter suggestions.
  return ['curiosity', 'creativity', 'helper instinct']
}

function buildDiscoverySuggestion(strength: string): DiscoverySuggestion {
  const map: Record<string, Omit<DiscoverySuggestion, 'strength'>> = {
    curiosity: {
      why: 'The child shows interest in exploring and asking deeper questions.',
      nextActivity: 'Offer two inquiry tasks and observe which one they pursue without prompting.',
      teacherPrompt: 'What part do you want to explore more, and why?',
    },
    creativity: {
      why: 'The child may thrive when allowed to create, imagine, or design.',
      nextActivity: 'Give a choice between a structured worksheet and a create-your-own artifact task.',
      teacherPrompt: 'How would you design this in your own way?',
    },
    'helper instinct': {
      why: 'The child appears energized by supporting peers and contributing to group wellbeing.',
      nextActivity: 'Assign a rotating peer-helper role and track emotional engagement.',
      teacherPrompt: 'What felt best when you helped someone today?',
    },
    'deep focus': {
      why: 'The child can sustain attention for long stretches on meaningful work.',
      nextActivity: 'Provide protected uninterrupted work blocks and compare engagement quality.',
      teacherPrompt: 'Which task made time pass quickly for you today?',
    },
    'pattern recognition': {
      why: 'The child may naturally spot logic, sequence, and structure.',
      nextActivity: 'Use puzzle vs. narrative task choices and observe preference and joy signals.',
      teacherPrompt: 'What pattern did you notice that others missed?',
    },
    'visual thinking': {
      why: 'The child may process best through images, diagrams, and spatial layout.',
      nextActivity: 'Offer visual mapping tasks and note confidence and persistence.',
      teacherPrompt: 'Can you show this idea as a picture or map?',
    },
    'strong memory': {
      why: 'The child may retain details and sequences more naturally than peers.',
      nextActivity: 'Use recall games vs. open creativity tasks to compare joy and energy.',
      teacherPrompt: 'How did you remember that so clearly?',
    },
    'high energy': {
      why: 'The child may come alive with movement and active expression.',
      nextActivity: 'Compare seated task vs. movement-based task and track emotional response.',
      teacherPrompt: 'When did your body feel most ready to learn today?',
    },
    'attention to detail': {
      why: 'The child may take pride in precision and careful completion.',
      nextActivity: 'Give detail-check responsibility in a class project and observe satisfaction.',
      teacherPrompt: 'What detail mattered most in your work?',
    },
  }
  const fallback = {
    why: 'The child is showing early signals in this area.',
    nextActivity: 'Offer two tasks they are good at and track which one they choose with more joy.',
    teacherPrompt: 'What was the best part of this activity for you?',
  }
  return { strength, ...(map[strength] ?? fallback) }
}

function getSuggestionsForEntry(entry: FollowUp): DiscoverySuggestion[] {
  const base =
    entry.suggestedStrengths.length > 0
      ? entry.suggestedStrengths
      : entry.selectedStrengths.length > 0
        ? entry.selectedStrengths
        : ['curiosity', 'creativity', 'helper instinct']
  return Array.from(new Set(base)).map((strength) => buildDiscoverySuggestion(strength))
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString()
}

function loadConsumedParentTokens(): string[] {
  const raw = sessionStorage.getItem('wine-app-consumed-parent-tokens')
  if (!raw) return []
  try {
    return JSON.parse(raw)
  } catch {
    return []
  }
}

function loadPublicShares(): PublicParentShare[] {
  const raw = localStorage.getItem(PUBLIC_SHARES_KEY)
  if (!raw) return []
  try {
    return JSON.parse(raw)
  } catch {
    return []
  }
}

function decodeParentShareFromToken(token: string): PublicParentShare | null {
  try {
    const data = JSON.parse(utf8Decoder.decode(base64ToBytes(token))) as {
      childName: string
      strengthsWithJoy: string[]
      latestJoyInsights: string[]
      expiresAt: string
      maxViews: number
    }
    return {
      token,
      childId: '',
      expiresAt: data.expiresAt,
      maxViews: data.maxViews,
      views: 0,
      snapshot: {
        childName: data.childName,
        strengthsWithJoy: data.strengthsWithJoy,
        latestJoyInsights: data.latestJoyInsights,
      },
    }
  } catch {
    return null
  }
}

function App() {
  const [password, setPassword] = useState('')
  const [unlockError, setUnlockError] = useState('')
  const [isUnlocked, setIsUnlocked] = useState(false)
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null)
  const [appData, setAppData] = useState<AppData>(emptyData())
  const [consumedParentTokens, setConsumedParentTokens] = useState<string[]>(() =>
    loadConsumedParentTokens(),
  )
  const [selectedChildId, setSelectedChildId] = useState<string>('')
  const [publicShares, setPublicShares] = useState<PublicParentShare[]>(loadPublicShares)
  const [childSearch, setChildSearch] = useState('')
  const [childForm, setChildForm] = useState({ name: '', grade: '', notes: '' })
  const [shareMessage, setShareMessage] = useState('')
  const [followUpError, setFollowUpError] = useState('')

  const [followUpState, setFollowUpState] = useState({
    observationAnswers: OBSERVATION_QUESTIONS.map((question) => ({ question, answer: '' })),
    activityNotes: '',
    selectedStrengths: [] as string[],
    customStrengths: '',
    joyCheck: {} as Record<string, boolean>,
  })

  const parentToken = useMemo(() => new URLSearchParams(window.location.search).get('parent'), [])

  useEffect(() => {
    if (!cryptoKey || !isUnlocked) return
    encryptData(cryptoKey, appData).then((encrypted) => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(encrypted))
    })
  }, [appData, cryptoKey, isUnlocked])

  useEffect(() => {
    localStorage.setItem(PUBLIC_SHARES_KEY, JSON.stringify(publicShares))
  }, [publicShares])

  useEffect(() => {
    sessionStorage.setItem('wine-app-consumed-parent-tokens', JSON.stringify(consumedParentTokens))
  }, [consumedParentTokens])

  const activeChild = useMemo(
    () => appData.children.find((child) => child.id === selectedChildId) ?? null,
    [appData.children, selectedChildId],
  )
  const latestShareForActiveChild = useMemo(() => {
    if (!activeChild) return null
    return appData.parentShares.find((share) => share.childId === activeChild.id) ?? null
  }, [activeChild, appData.parentShares])
  const filteredChildren = useMemo(() => {
    const query = normalizeText(childSearch)
    if (!query) return appData.children
    return appData.children.filter((child) =>
      normalizeText(`${child.name} ${child.grade} ${child.notes}`).includes(query),
    )
  }, [appData.children, childSearch])
  const dashboardStats = useMemo(() => {
    const totalChildren = appData.children.length
    const totalFollowUps = appData.children.reduce((sum, child) => sum + child.followUps.length, 0)
    const strengthsWithJoy = appData.children.flatMap((child) =>
      child.followUps.flatMap((entry) => entry.finalStrengths),
    ).length
    return { totalChildren, totalFollowUps, strengthsWithJoy }
  }, [appData.children])

  const suggested = useMemo(
    () => suggestStrengths(followUpState.observationAnswers, followUpState.activityNotes),
    [followUpState.observationAnswers, followUpState.activityNotes],
  )
  const discoverySuggestions = useMemo(
    () => suggested.map((strength) => buildDiscoverySuggestion(strength)),
    [suggested],
  )

  const allSelectableStrengths = useMemo(() => {
    const custom = followUpState.customStrengths
      .split(',')
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean)
    return Array.from(new Set([...BASE_STRENGTHS, ...custom, ...suggested]))
  }, [followUpState.customStrengths, suggested])

  const parentShareView = useMemo(() => {
    if (!parentToken) return null
    return (
      publicShares.find((share) => share.token === parentToken) ??
      decodeParentShareFromToken(parentToken)
    )
  }, [publicShares, parentToken])

  useEffect(() => {
    if (!parentShareView) return
    const alreadyConsumedInSession = consumedParentTokens.includes(parentShareView.token)
    const isExpired = new Date(parentShareView.expiresAt).getTime() < Date.now()
    const isUsedUp = parentShareView.views >= parentShareView.maxViews
    if (isExpired || isUsedUp || alreadyConsumedInSession) return
    setPublicShares((prev) => {
      const exists = prev.some((share) => share.token === parentShareView.token)
      const next = exists
        ? prev.map((share) =>
            share.token === parentShareView.token ? { ...share, views: share.views + 1 } : share,
          )
        : [{ ...parentShareView, views: 1 }, ...prev]
      return next
    })
    setConsumedParentTokens((prev) =>
      prev.includes(parentShareView.token) ? prev : [...prev, parentShareView.token],
    )
  }, [consumedParentTokens, parentShareView])

  useEffect(() => {
    if (activeChild) return
    if (filteredChildren.length > 0) {
      setSelectedChildId(filteredChildren[0].id)
      return
    }
    if (appData.children.length > 0) {
      setSelectedChildId(appData.children[0].id)
    }
  }, [activeChild, appData.children, filteredChildren])

  async function handleUnlock(e: FormEvent) {
    e.preventDefault()
    setUnlockError('')
    try {
      const salt = getOrCreateSalt()
      const key = await deriveKey(password, salt)
      const encryptedRaw = localStorage.getItem(STORAGE_KEY)
      if (!encryptedRaw) {
        const initial = emptyData()
        const encrypted = await encryptData(key, initial)
        localStorage.setItem(STORAGE_KEY, JSON.stringify(encrypted))
        setAppData(initial)
        setSelectedChildId('')
      } else {
        const parsed: EncryptedPayload = JSON.parse(encryptedRaw)
        const decrypted = await decryptData(key, parsed)
        setAppData(decrypted)
        setSelectedChildId(decrypted.children[0]?.id ?? '')
      }
      setCryptoKey(key)
      setIsUnlocked(true)
    } catch {
      setUnlockError('Could not unlock data. Check your password.')
    }
  }

  function addChild(e: FormEvent) {
    e.preventDefault()
    if (!childForm.name.trim()) return
    const child: ChildRecord = {
      id: randomId(),
      name: childForm.name.trim(),
      grade: childForm.grade.trim(),
      notes: childForm.notes.trim(),
      createdAt: nowIso(),
      followUps: [],
    }
    setAppData((prev) => ({ ...prev, children: [child, ...prev.children] }))
    setSelectedChildId(child.id)
    setChildForm({ name: '', grade: '', notes: '' })
  }

  function toggleStrength(strength: string) {
    setFollowUpState((prev) => {
      const next = prev.selectedStrengths.includes(strength)
        ? prev.selectedStrengths.filter((item) => item !== strength)
        : [...prev.selectedStrengths, strength]
      return { ...prev, selectedStrengths: next }
    })
  }

  function saveFollowUp(e: FormEvent) {
    e.preventDefault()
    if (!activeChild) return

    const hasAnyInput =
      followUpState.observationAnswers.some((item) => item.answer.trim().length > 0) ||
      followUpState.activityNotes.trim().length > 0 ||
      followUpState.selectedStrengths.length > 0
    if (!hasAnyInput) {
      setFollowUpError('Add at least one observation or activity note before saving a follow-up.')
      return
    }

    const finalStrengths = followUpState.selectedStrengths.filter((strength) => followUpState.joyCheck[strength])
    if (followUpState.selectedStrengths.length > 0 && finalStrengths.length === 0) {
      setFollowUpError(
        'Saved as draft: strengths selected but not joy-confirmed yet. Tick joy boxes later to confirm.',
      )
    } else {
      setFollowUpError('')
    }
    const entry: FollowUp = {
      id: randomId(),
      createdAt: nowIso(),
      observations: followUpState.observationAnswers.filter((item) => item.answer.trim().length > 0),
      suggestedStrengths: suggested,
      activityNotes: followUpState.activityNotes.trim(),
      selectedStrengths: followUpState.selectedStrengths,
      customStrengths: followUpState.customStrengths,
      joyCheck: followUpState.joyCheck,
      finalStrengths,
    }

    setAppData((prev) => ({
      ...prev,
      children: prev.children.map((child) =>
        child.id === activeChild.id ? { ...child, followUps: [entry, ...child.followUps] } : child,
      ),
    }))

    setFollowUpState({
      observationAnswers: OBSERVATION_QUESTIONS.map((question) => ({ question, answer: '' })),
      activityNotes: '',
      selectedStrengths: [],
      customStrengths: '',
      joyCheck: {},
    })
  }

  function buildSuggestions(strength: string) {
    const map: Record<string, string> = {
      curiosity: 'Offer open-ended questions and mini investigation tasks each week.',
      'deep focus': 'Protect quiet blocks where they can stay on one meaningful challenge.',
      creativity: 'Give choice-driven projects with drawing, storytelling, or making.',
      'visual thinking': 'Use diagrams, color coding, and mind maps during lessons.',
      'helper instinct': 'Assign peer support roles and reflective leadership moments.',
      'pattern recognition': 'Use puzzles, sequencing, and logic-rich warmups.',
      empathy: 'Invite them into class community check-ins and conflict support.',
      honesty: 'Use trust-based classroom roles where integrity matters.',
    }
    return map[strength] ?? 'Give regular opportunities to practice this strength in joyful tasks.'
  }

  function createParentLink(child: ChildRecord, expiresInDays: number, maxViews: number) {
    const latest = child.followUps[0]
    if (!latest) {
      setShareMessage('Add at least one follow-up before creating a parent link.')
      return
    }

    const strengthsWithJoy = latest.finalStrengths
    const latestJoyInsights = latest.observations
      .filter((item) => item.answer.trim().length > 0)
      .map((item) => `${item.question} ${item.answer}`)
      .slice(0, 4)

    const shareData = {
      childName: child.name,
      strengthsWithJoy,
      latestJoyInsights,
      expiresAt: new Date(Date.now() + expiresInDays * 86400000).toISOString(),
      maxViews,
    }

    const encodedData = bytesToBase64(utf8.encode(JSON.stringify(shareData)))
    
    const share: ParentShare = {
      token: encodedData,
      childId: child.id,
      createdAt: nowIso(),
      expiresAt: shareData.expiresAt,
      maxViews,
      views: 0,
      snapshot: { childName: child.name, strengthsWithJoy, latestJoyInsights },
    }
    
    setAppData((prev) => ({
      ...prev,
      // Keep only one active/recent share per child to avoid stale links.
      parentShares: [share, ...prev.parentShares.filter((item) => item.childId !== child.id)],
    }))

    const { createdAt: _createdAt, ...publicShare } = share
    setPublicShares((prev) => [
      publicShare,
      ...prev.filter((item) => item.childId !== child.id),
    ])

    const link = `${window.location.origin}${window.location.pathname}?parent=${encodedData}`
    setShareMessage(`One-time link created and copied to clipboard: ${link}`)
    navigator.clipboard.writeText(link).catch(() => {
      setShareMessage(`One-time link created: ${link}`)
    })
  }

  function getShareStatus(share: ParentShare | null) {
    if (!share) return null
    const isExpired = new Date(share.expiresAt).getTime() < Date.now()
    const isUsedUp = share.views >= share.maxViews
    if (isExpired || isUsedUp) return 'expired'
    return 'active'
  }

  function applyPromptPack(pack: PromptPack) {
    setFollowUpState((prev) => ({
      ...prev,
      observationAnswers: OBSERVATION_QUESTIONS.map((question, index) => ({
        question,
        answer: pack.observationAnswers[index] ?? '',
      })),
      activityNotes: pack.activityNotes,
    }))
  }

  if (parentToken) {
    if (!parentShareView) {
      return (
        <main className="app-shell">
          <section className="card narrow">
            <h1>Parent link unavailable</h1>
            <p>This link was not found or has already been removed.</p>
          </section>
        </main>
      )
    }
    const isExpired = new Date(parentShareView.expiresAt).getTime() < Date.now()
    const isUsedUp = parentShareView.views >= parentShareView.maxViews
    const hasSessionAccess = consumedParentTokens.includes(parentShareView.token)
    if (isExpired || (isUsedUp && !hasSessionAccess)) {
      return (
        <main className="app-shell">
          <section className="card narrow">
            <h1>Parent link expired</h1>
            <p>This one-time link can no longer be used.</p>
          </section>
        </main>
      )
    }
  return (
      <main className="app-shell">
        <section className="card">
          <h1>{parentShareView.snapshot.childName}: strengths that spark joy</h1>
          <p>
            Shared by your teacher to celebrate what helps this child come alive. No clinical labels, no diagnosis.
          </p>
          <h2>Confirmed strengths + joy</h2>
          <ul>
            {parentShareView.snapshot.strengthsWithJoy.map((strength: string) => (
              <li key={strength}>{strength}</li>
            ))}
          </ul>
          <h2>Recent joyful moments</h2>
          <ul>
            {parentShareView.snapshot.latestJoyInsights.map((insight: string) => (
              <li key={insight}>{insight}</li>
            ))}
          </ul>
        </section>
      </main>
    )
  }

  if (!isUnlocked) {
    return (
      <main className="app-shell">
        <section className="card narrow">
          <h1>Vessel</h1>
          <p>
            Private teacher tool for helping each child discover strengths that bring joy.
            Data is encrypted locally using AES-256.
          </p>
          <p>
            Important: use the same URL (host + port) and the same password each time, or saved local data will not appear.
          </p>
          <form onSubmit={handleUnlock}>
            <label>
              Teacher password
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Set or enter your password"
              />
            </label>
            <button type="submit">Unlock app</button>
          </form>
          {unlockError && <p className="error">{unlockError}</p>}
        </section>
      </main>
    )
  }

  return (
    <main className="app-shell">
      <header className="card">
        <h1>Vessel</h1>
        <p>
          Instead of forcing fit, discover what each child is naturally good at and what makes their face light up.
        </p>
      </header>

      <section className="stats-grid">
        <article className="stat-card">
          <h3>Children tracked</h3>
          <strong>{dashboardStats.totalChildren}</strong>
        </article>
        <article className="stat-card">
          <h3>Follow-ups logged</h3>
          <strong>{dashboardStats.totalFollowUps}</strong>
        </article>
        <article className="stat-card">
          <h3>Joy-confirmed strengths</h3>
          <strong>{dashboardStats.strengthsWithJoy}</strong>
        </article>
      </section>

      <section className="grid two">
        <article className="card">
          <h2>Add child</h2>
          <form onSubmit={addChild}>
            <label>
              Name
              <input
                value={childForm.name}
                onChange={(e) => setChildForm((prev) => ({ ...prev, name: e.target.value }))}
                required
              />
            </label>
            <label>
              Grade / class
              <input
                value={childForm.grade}
                onChange={(e) => setChildForm((prev) => ({ ...prev, grade: e.target.value }))}
              />
            </label>
            <label>
              Notes
              <textarea
                value={childForm.notes}
                onChange={(e) => setChildForm((prev) => ({ ...prev, notes: e.target.value }))}
              />
            </label>
            <button type="submit">Save child</button>
          </form>
        </article>

        <article className="card">
          <h2>Children</h2>
          <label>
            Search child
            <input
              value={childSearch}
              onChange={(e) => setChildSearch(e.target.value)}
              placeholder="Search by name, grade, or notes"
            />
          </label>
          <div className="list">
            {filteredChildren.map((child) => (
              <button
                key={child.id}
                className={selectedChildId === child.id ? 'list-item active' : 'list-item'}
                onClick={() => setSelectedChildId(child.id)}
              >
                <strong>{child.name}</strong>
                <span>{child.grade || 'No grade set'}</span>
                <span>{child.followUps.length} follow-ups</span>
              </button>
            ))}
            {appData.children.length === 0 && <p>No children yet.</p>}
            {appData.children.length > 0 && filteredChildren.length === 0 && <p>No matches found.</p>}
          </div>
        </article>
      </section>

      <section className="card">
        <h2>Prompt Lab: quick talent discovery scenarios</h2>
        <p>
          Use one of these starter scenarios to test the workflow, then edit with real classroom observations.
        </p>
        <div className="prompt-grid">
          {PROMPT_PACKS.map((pack) => (
            <article key={pack.id} className="prompt-card">
              <h3>{pack.title}</h3>
              <p>{pack.ageBand}</p>
              <button type="button" onClick={() => applyPromptPack(pack)}>
                Use this prompt set
              </button>
            </article>
          ))}
        </div>
      </section>

      {!activeChild && appData.children.length > 0 && (
        <section className="card">
          <h2>Select a child to view follow-ups</h2>
          <p>Choose a child from the list to see observations, follow-up history, and parent sharing.</p>
        </section>
      )}

      {activeChild && (
        <>
          <section className="card">
            <h2>Observe and reflect: {activeChild.name}</h2>
            <form onSubmit={saveFollowUp}>
              <h3>1) Observation prompts</h3>
              {followUpState.observationAnswers.map((item, index) => (
                <label key={item.question}>
                  {item.question}
                  <textarea
                    value={item.answer}
                    onChange={(e) =>
                      setFollowUpState((prev) => {
                        const copy = [...prev.observationAnswers]
                        copy[index] = { ...copy[index], answer: e.target.value }
                        return { ...prev, observationAnswers: copy }
                      })
                    }
                  />
                </label>
              ))}

              <h3>Suggested strengths from keywords</h3>
              <p>{suggested.length ? suggested.join(', ') : 'No suggestions yet. Add more observations.'}</p>
              {discoverySuggestions.length > 0 && (
                <div className="suggestion-panel">
                  <h3>Talent discovery suggestions (what to try next)</h3>
                  {discoverySuggestions.map((item) => (
                    <article key={item.strength} className="entry">
                      <p>
                        <strong>{item.strength}</strong>: {item.why}
                      </p>
                      <p>
                        <strong>Try:</strong> {item.nextActivity}
                      </p>
                      <p>
                        <strong>Ask:</strong> {item.teacherPrompt}
                      </p>
                    </article>
                  ))}
                </div>
              )}

              <h3>2) In-app activity notes</h3>
              <label>
                Write what happened during choice tests, facial-expression moments, and “best part of your day” prompts.
                <textarea
                  value={followUpState.activityNotes}
                  onChange={(e) => setFollowUpState((prev) => ({ ...prev, activityNotes: e.target.value }))}
                />
              </label>

              <h3>3) Strengths + joy check</h3>
              <label>
                Add custom strengths (comma-separated)
                <input
                  value={followUpState.customStrengths}
                  onChange={(e) => setFollowUpState((prev) => ({ ...prev, customStrengths: e.target.value }))}
                  placeholder="e.g., storytelling, music sensitivity"
                />
              </label>
              <div className="chip-wrap">
                {allSelectableStrengths.map((strength) => (
                  <button
                    key={strength}
                    type="button"
                    className={followUpState.selectedStrengths.includes(strength) ? 'chip active' : 'chip'}
                    onClick={() => toggleStrength(strength)}
                  >
                    {strength}
                  </button>
                ))}
              </div>

              {followUpState.selectedStrengths.length > 0 && (
                <div className="joy-check">
                  <p>Does this actually make the child happy, or are they just good at it?</p>
                  {followUpState.selectedStrengths.map((strength) => (
                    <label key={strength} className="row">
                      <span>{strength}</span>
                      <input
                        type="checkbox"
                        checked={Boolean(followUpState.joyCheck[strength])}
                        onChange={(e) =>
                          setFollowUpState((prev) => ({
                            ...prev,
                            joyCheck: { ...prev.joyCheck, [strength]: e.target.checked },
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
              )}

              {followUpError && <p className="error">{followUpError}</p>}
              <button type="submit">Save follow-up</button>
            </form>
          </section>

          <section className="card">
            <h2>Growth suggestions + parent sharing</h2>
            {activeChild.followUps.length === 0 && <p>No follow-ups yet.</p>}
            {activeChild.followUps.map((entry) => (
              <article key={entry.id} className="entry">
                <h3>Follow-up on {formatDate(entry.createdAt)}</h3>
                <p>
                  Confirmed strengths with joy:{' '}
                  {entry.finalStrengths.length ? entry.finalStrengths.join(', ') : 'None confirmed yet.'}
                </p>
                {entry.finalStrengths.length === 0 && (
                  <p>
                    Possible strengths to review: {entry.selectedStrengths.length ? entry.selectedStrengths.join(', ') : 'No strengths selected yet.'}
                  </p>
                )}
                <div className="data-block">
                  <h4>All recorded data</h4>
                  <p>
                    <strong>Detected suggestions:</strong>{' '}
                    {entry.suggestedStrengths.length ? entry.suggestedStrengths.join(', ') : 'None detected in this entry.'}
                  </p>
                  <p>
                    <strong>Selected strengths:</strong>{' '}
                    {entry.selectedStrengths.length ? entry.selectedStrengths.join(', ') : 'None selected.'}
                  </p>
                  <p>
                    <strong>Activity notes:</strong> {entry.activityNotes || 'No activity notes added.'}
                  </p>
                  <h4>Observation answers</h4>
                  {entry.observations.length > 0 ? (
                    <ul>
                      {entry.observations.map((obs) => (
                        <li key={`${entry.id}-${obs.question}`}>
                          <strong>{obs.question}</strong> {obs.answer}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>No observation answers saved in this follow-up.</p>
                  )}
                </div>

                <div className="data-block">
                  <h4>Suggestions for this follow-up</h4>
                  <ul>
                    {getSuggestionsForEntry(entry).map((item) => (
                      <li key={`${entry.id}-${item.strength}`}>
                        <strong>{item.strength}:</strong> {item.nextActivity} Ask: {item.teacherPrompt}
                      </li>
                    ))}
                  </ul>
                </div>
                {entry.finalStrengths.length > 0 && (
                  <ul>
                    {entry.finalStrengths.map((strength) => (
                      <li key={strength}>
                        <strong>{strength}:</strong> {buildSuggestions(strength)}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))}
            <div className="share-row">
              {getShareStatus(latestShareForActiveChild) === 'active' && (
                <p>
                  Current parent link is active ({latestShareForActiveChild?.views ?? 0}/
                  {latestShareForActiveChild?.maxViews ?? 1} views used).
                </p>
              )}
              {getShareStatus(latestShareForActiveChild) === 'expired' && (
                <p>Last parent link expired or was already used. Generate a fresh link below.</p>
              )}
              <button type="button" onClick={() => createParentLink(activeChild, 7, 1)}>
                {getShareStatus(latestShareForActiveChild) === 'active'
                  ? 'Generate new parent link'
                  : 'Generate one-time parent link (7 days / 1 view)'}
              </button>
              {latestShareForActiveChild && (
                <p>
                  Latest link:{' '}
                  {`${window.location.origin}${window.location.pathname}?parent=${latestShareForActiveChild.token}`}
                </p>
              )}
              {shareMessage && <p>{shareMessage}</p>}
            </div>
          </section>
        </>
      )}
    </main>
  )
}

export default App
