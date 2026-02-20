'use client'

import React, { useState, useEffect, useRef, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { pauseSchedule, resumeSchedule, listSchedules, getScheduleLogs, cronToHuman } from '@/lib/scheduler'
import { HiOutlineHeart, HiHeart, HiOutlineCog6Tooth, HiOutlineCommandLine, HiOutlineCodeBracket, HiOutlineDocumentText, HiOutlineFolder, HiOutlineFolderOpen, HiOutlineCheck, HiOutlineXMark, HiOutlinePlus, HiOutlineArrowPath, HiOutlineClock, HiOutlinePlay, HiOutlinePause, HiOutlineShieldCheck, HiOutlineCpuChip, HiOutlineGlobeAlt, HiOutlineBolt, HiOutlineChevronRight, HiOutlineCalendar, HiOutlineEnvelope, HiOutlineChartBar, HiOutlineEye, HiOutlineStar, HiOutlineSquare3Stack3D, HiOutlineSignal, HiOutlineSparkles, HiMiniChevronDown } from 'react-icons/hi2'
import { FiGithub, FiMessageSquare, FiSettings, FiTerminal, FiFile, FiActivity } from 'react-icons/fi'
import { BiLoaderAlt } from 'react-icons/bi'

// ─── Constants ───────────────────────────────────────────────────────────────
const BUILDER_AGENT_ID = '6998c198a7b64acab9966982'
const LIFE_AGENT_ID = '6998c198344803d1bba8942a'
const LIFE_SCHEDULE_ID = '6998c1a0399dfadeac37d4be'

// ─── Color Constants ─────────────────────────────────────────────────────────
const C = {
  bg: 'hsl(30 8% 6%)',
  card: 'hsl(30 6% 9%)',
  cardHover: 'hsl(30 6% 11%)',
  popover: 'hsl(30 5% 12%)',
  primary: 'hsl(40 50% 55%)',
  primaryDim: 'hsl(40 50% 45%)',
  accent: 'hsl(40 60% 60%)',
  fg: 'hsl(30 10% 90%)',
  fgDim: 'hsl(30 8% 55%)',
  border: 'hsl(30 6% 20%)',
  secondary: 'hsl(30 5% 14%)',
  muted: 'hsl(30 5% 18%)',
  input: 'hsl(30 5% 25%)',
  success: '#10b981',
  error: '#ef4444',
  codeGold: '#c8a23c',
  codeGreen: '#6ee7b7',
  codePurple: '#c084fc',
  codeWhite: '#e2ddd5',
}

// ─── Interfaces ──────────────────────────────────────────────────────────────
interface BuilderResponse {
  overview: string
  code: string
  language: string
  explanation: string
  suggestions: string[]
}

interface LifeTask {
  name: string
  status: string
  confidence: number
  estimated_time: string
  auto_queue: boolean
}

interface LifeResponse {
  summary: string
  tasks: LifeTask[]
  execution_plan: string
  next_heartbeat_tasks: string[]
  platforms_involved: string[]
}

// ─── ErrorBoundary ───────────────────────────────────────────────────────────
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center" style={{ background: C.bg, color: C.fg }}>
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-sans font-medium mb-2">Something went wrong</h2>
            <p className="text-sm mb-4" style={{ color: C.fgDim }}>{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 text-sm font-sans" style={{ background: C.primary, color: C.bg }}>
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Markdown Renderer ───────────────────────────────────────────────────────
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold" style={{ color: C.fg }}>
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-sans font-medium text-sm mt-3 mb-1" style={{ color: C.primary }}>{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-sans font-medium text-base mt-3 mb-1" style={{ color: C.primary }}>{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-sans font-medium text-lg mt-4 mb-2" style={{ color: C.primary }}>{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm leading-relaxed" style={{ color: C.fgDim }}>{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm leading-relaxed" style={{ color: C.fgDim }}>{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed" style={{ color: C.fgDim }}>{formatInline(line)}</p>
      })}
    </div>
  )
}

// ─── Simulated Code Highlighting ─────────────────────────────────────────────
function renderHighlightedCode(code: string) {
  if (!code) return null
  const keywords = ['const', 'let', 'var', 'function', 'return', 'import', 'export', 'from', 'if', 'else', 'for', 'while', 'class', 'interface', 'type', 'async', 'await', 'new', 'this', 'try', 'catch', 'throw', 'default', 'extends', 'implements', 'public', 'private', 'protected', 'static', 'void', 'string', 'number', 'boolean', 'def', 'self', 'print', 'True', 'False', 'None', 'in', 'not', 'and', 'or']
  const lines = code.split('\n')
  return lines.map((line, lineIdx) => {
    const parts: React.ReactNode[] = []
    let remaining = line
    let partIdx = 0

    // Handle comments
    const commentIdx = remaining.indexOf('//')
    const hashIdx = remaining.indexOf('#')
    const commentStart = commentIdx >= 0 ? commentIdx : (hashIdx >= 0 && !remaining.startsWith('#!') ? hashIdx : -1)

    if (commentStart >= 0) {
      const before = remaining.slice(0, commentStart)
      const comment = remaining.slice(commentStart)
      parts.push(<span key={partIdx++} style={{ color: C.codeWhite }}>{before}</span>)
      parts.push(<span key={partIdx++} style={{ color: C.fgDim, fontStyle: 'italic' }}>{comment}</span>)
    } else {
      // Tokenize with regex
      const tokenRegex = /("[^"]*"|'[^']*'|`[^`]*`|\b\w+\b|[^\s\w]+|\s+)/g
      let match
      while ((match = tokenRegex.exec(remaining)) !== null) {
        const token = match[0]
        if ((token.startsWith('"') || token.startsWith("'") || token.startsWith('`')) && token.length > 1) {
          parts.push(<span key={partIdx++} style={{ color: C.codeGreen }}>{token}</span>)
        } else if (keywords.includes(token)) {
          parts.push(<span key={partIdx++} style={{ color: C.codeGold }}>{token}</span>)
        } else if (/^\d+$/.test(token)) {
          parts.push(<span key={partIdx++} style={{ color: C.codePurple }}>{token}</span>)
        } else {
          parts.push(<span key={partIdx++} style={{ color: C.codeWhite }}>{token}</span>)
        }
      }
    }

    return (
      <div key={lineIdx} className="flex">
        <span className="select-none w-10 text-right pr-4 shrink-0" style={{ color: C.fgDim, fontSize: '11px' }}>{lineIdx + 1}</span>
        <span className="flex-1 whitespace-pre">{parts}</span>
      </div>
    )
  })
}

// ─── Mock Data ───────────────────────────────────────────────────────────────
const MOCK_TASKS = [
  { name: 'API Gateway Setup', phase: 1, status: 'completed', progress: 100 },
  { name: 'Auth Module', phase: 1, status: 'in-progress', progress: 65 },
  { name: 'Database Schema', phase: 1, status: 'pending', progress: 0 },
  { name: 'Frontend Shell', phase: 2, status: 'pending', progress: 0 },
  { name: 'WebSocket Layer', phase: 2, status: 'pending', progress: 0 },
]

const MOCK_FILES = [
  { name: 'src', type: 'folder' as const, children: [
    { name: 'components', type: 'folder' as const, children: [
      { name: 'Header.tsx', type: 'file' as const },
      { name: 'Sidebar.tsx', type: 'file' as const },
    ]},
    { name: 'api', type: 'folder' as const, children: [
      { name: 'routes.ts', type: 'file' as const },
      { name: 'middleware.ts', type: 'file' as const },
    ]},
    { name: 'main.ts', type: 'file' as const },
  ]},
  { name: 'config', type: 'folder' as const, children: [
    { name: 'config.ts', type: 'file' as const },
    { name: 'env.ts', type: 'file' as const },
  ]},
  { name: 'utils.ts', type: 'file' as const },
]

const MOCK_CODE = `import { Router } from 'express'
import { authMiddleware } from './middleware'
import { db } from '../config/database'

const router = Router()

// Sovereign API Gateway
router.use(authMiddleware)

router.get('/status', async (req, res) => {
  const health = await db.ping()
  return res.json({
    status: 'operational',
    uptime: process.uptime(),
    ensemble: 94,
    secure: true
  })
})

export default router`

const MOCK_LIFE_TASKS = [
  { name: 'Morning routine check', status: 'completed', time: '2m ago' },
  { name: 'Email digest processed', status: 'completed', time: '15m ago' },
  { name: 'Calendar optimization', status: 'running', time: 'now' },
  { name: 'Evening review', status: 'pending', time: 'scheduled' },
  { name: 'Weekly summary', status: 'pending', time: 'scheduled' },
  { name: 'Fitness tracker sync', status: 'scheduled', time: 'next heartbeat' },
]

const MOCK_SKILLS = [
  { name: 'Calendar', icon: HiOutlineCalendar, active: true },
  { name: 'Email', icon: HiOutlineEnvelope, active: true },
  { name: 'GitHub', icon: FiGithub, active: true },
  { name: 'Fitness', icon: FiActivity, active: true },
  { name: 'Finance', icon: HiOutlineChartBar, active: false },
  { name: 'Smart Home', icon: HiOutlineCpuChip, active: false },
]

const MOCK_ACTIVITY = [
  { time: '09:15', text: 'Calendar synced successfully' },
  { time: '09:00', text: 'Heartbeat cycle completed' },
  { time: '08:45', text: 'Email digest generated' },
  { time: '08:30', text: 'Morning routine initiated' },
]

// ─── Sub-Components ──────────────────────────────────────────────────────────

function StatusDot({ active, pulse }: { active: boolean; pulse?: boolean }) {
  return (
    <span
      className={`inline-block w-2 h-2 rounded-full ${pulse && active ? 'animate-pulse' : ''}`}
      style={{ background: active ? C.success : C.fgDim }}
    />
  )
}

function MetricCard({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="flex-1 p-3 border" style={{ background: C.card, borderColor: C.border }}>
      <div className="flex items-center gap-2 mb-1">
        <span style={{ color: C.primary }}>{icon}</span>
        <span className="font-sans text-lg font-medium tracking-wide" style={{ color: C.fg }}>{value}</span>
      </div>
      <span className="font-sans text-xs tracking-wider uppercase" style={{ color: C.fgDim }}>{label}</span>
    </div>
  )
}

function TaskItem({ name, status, progress }: { name: string; status: string; progress: number }) {
  return (
    <div className="flex items-center gap-3 py-2 px-3 border-b" style={{ borderColor: C.border }}>
      {status === 'completed' ? (
        <HiOutlineCheck className="w-4 h-4 shrink-0" style={{ color: C.success }} />
      ) : status === 'in-progress' ? (
        <BiLoaderAlt className="w-4 h-4 shrink-0 animate-spin" style={{ color: C.primary }} />
      ) : (
        <span className="w-4 h-4 shrink-0 rounded-full border" style={{ borderColor: C.fgDim }} />
      )}
      <div className="flex-1 min-w-0">
        <span className="font-sans text-sm" style={{ color: status === 'completed' ? C.fgDim : C.fg }}>{name}</span>
        {status === 'in-progress' && (
          <div className="mt-1 w-full h-1" style={{ background: C.muted }}>
            <div className="h-full" style={{ width: `${progress}%`, background: C.primary }} />
          </div>
        )}
      </div>
      {status === 'in-progress' && (
        <span className="font-mono text-xs" style={{ color: C.primary }}>{progress}%</span>
      )}
    </div>
  )
}

interface FileNode {
  name: string
  type: 'file' | 'folder'
  children?: FileNode[]
}

function FileTreeItem({ node, depth, activeFile, onSelect }: { node: FileNode; depth: number; activeFile: string; onSelect: (name: string) => void }) {
  const [open, setOpen] = useState(depth === 0)
  const isFolder = node.type === 'folder'
  const isActive = !isFolder && node.name === activeFile

  return (
    <div>
      <button
        className="flex items-center gap-1.5 w-full text-left py-1 hover:opacity-80 transition-opacity"
        style={{ paddingLeft: `${depth * 12 + 8}px`, color: isActive ? C.primary : C.fgDim }}
        onClick={() => {
          if (isFolder) setOpen(!open)
          else onSelect(node.name)
        }}
      >
        {isFolder ? (
          open ? <HiOutlineFolderOpen className="w-3.5 h-3.5 shrink-0" style={{ color: C.primary }} /> : <HiOutlineFolder className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <FiFile className="w-3 h-3 shrink-0" />
        )}
        <span className="font-mono text-xs truncate">{node.name}</span>
      </button>
      {isFolder && open && Array.isArray(node.children) && node.children.map((child, i) => (
        <FileTreeItem key={i} node={child} depth={depth + 1} activeFile={activeFile} onSelect={onSelect} />
      ))}
    </div>
  )
}

// ─── Top Bar ─────────────────────────────────────────────────────────────────

function TopBar({ mode, setMode, heartbeatActive }: { mode: string; setMode: (m: string) => void; heartbeatActive: boolean }) {
  return (
    <div className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-6 h-12 border-b backdrop-blur-sm" style={{ background: `${C.bg}ee`, borderColor: C.border }}>
      <div className="flex items-center gap-3">
        <HiOutlineSparkles className="w-4 h-4" style={{ color: C.primary }} />
        <span className="font-serif text-sm font-medium" style={{ letterSpacing: '0.2em', color: C.primary }}>MAHAKALA PRIME</span>
      </div>

      <div className="flex items-center gap-0 border" style={{ borderColor: C.border }}>
        <button
          className="px-4 py-1.5 font-sans text-xs tracking-wider transition-colors"
          style={{ background: mode === 'builder' ? C.primary : 'transparent', color: mode === 'builder' ? C.bg : C.fgDim }}
          onClick={() => setMode('builder')}
        >
          BUILDER
        </button>
        <button
          className="px-4 py-1.5 font-sans text-xs tracking-wider transition-colors"
          style={{ background: mode === 'life' ? C.primary : 'transparent', color: mode === 'life' ? C.bg : C.fgDim }}
          onClick={() => setMode('life')}
        >
          LIFE
        </button>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          <StatusDot active={heartbeatActive} pulse />
          <span className="font-mono text-xs" style={{ color: C.fgDim }}>HEARTBEAT</span>
        </div>
        <span className="font-mono text-xs px-2 py-0.5 border" style={{ color: C.primary, borderColor: C.border }}>ENSEMBLE 94%</span>
        <div className="flex items-center gap-1">
          <HiOutlineShieldCheck className="w-3.5 h-3.5" style={{ color: C.success }} />
          <span className="font-mono text-xs" style={{ color: C.success }}>SECURE</span>
        </div>
        <div className="flex items-center gap-2" style={{ color: C.fgDim }}>
          <FiGithub className="w-3.5 h-3.5 cursor-pointer hover:opacity-70 transition-opacity" />
          <FiMessageSquare className="w-3.5 h-3.5 cursor-pointer hover:opacity-70 transition-opacity" />
          <FiSettings className="w-3.5 h-3.5 cursor-pointer hover:opacity-70 transition-opacity" />
        </div>
      </div>
    </div>
  )
}

// ─── Bottom Status Bar ───────────────────────────────────────────────────────

function BottomBar({ heartbeatActive }: { heartbeatActive: boolean }) {
  return (
    <div className="fixed bottom-0 left-0 right-0 z-50 flex items-center justify-between px-6 h-8 border-t" style={{ background: C.bg, borderColor: C.border }}>
      <div className="flex items-center gap-5">
        <div className="flex items-center gap-1.5">
          <StatusDot active={heartbeatActive} pulse />
          <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>{heartbeatActive ? 'Active' : 'Paused'}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <HiOutlineClock className="w-3 h-3" style={{ color: C.fgDim }} />
          <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>5 Tasks</span>
        </div>
        <div className="flex items-center gap-1.5">
          <HiOutlineCpuChip className="w-3 h-3" style={{ color: C.fgDim }} />
          <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>2.4K tokens</span>
        </div>
      </div>
      <div className="flex items-center gap-5">
        <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>GPU 45%</span>
        <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>Skills 4/6</span>
        <span className="font-mono text-[10px]" style={{ color: C.primary }}>Ensemble 94%</span>
        <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>Temp 0.4</span>
      </div>
    </div>
  )
}

// ─── Builder Mode ────────────────────────────────────────────────────────────

function BuilderMode({ sampleData }: { sampleData: boolean }) {
  const [activeFile, setActiveFile] = useState('main.ts')
  const [activeTab, setActiveTab] = useState('main.ts')
  const tabs = ['main.ts', 'config.ts', 'utils.ts']

  return (
    <div className="flex gap-4 h-full" style={{ minHeight: 'calc(100vh - 220px)' }}>
      {/* Left Column - Planning Throne */}
      <div className="w-[45%] flex flex-col gap-4 shrink-0">
        <div className="border p-4" style={{ background: C.card, borderColor: C.border }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <HiOutlineStar className="w-4 h-4" style={{ color: C.primary }} />
              <span className="font-serif text-sm tracking-wider" style={{ color: C.fg }}>PLANNING THRONE</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="font-sans text-xs" style={{ color: C.fgDim }}>Sovereign Core</span>
              <span className="font-mono text-[10px] px-1.5 py-0.5" style={{ background: `${C.success}22`, color: C.success }}>ACTIVE</span>
            </div>
          </div>

          {/* Metric Cards */}
          <div className="flex gap-2 mb-4">
            <MetricCard icon={<HiOutlineSquare3Stack3D className="w-4 h-4" />} value={sampleData ? '12' : '0'} label="Active Tasks" />
            <MetricCard icon={<HiOutlineChartBar className="w-4 h-4" />} value={sampleData ? '87%' : '--'} label="Focus Score" />
            <MetricCard icon={<HiOutlineCalendar className="w-4 h-4" />} value={sampleData ? '3' : '0'} label="Events Today" />
          </div>

          {/* Task List */}
          <div>
            {sampleData ? (
              <>
                <div className="flex items-center gap-2 py-2 px-3">
                  <span className="font-mono text-[10px] tracking-wider" style={{ color: C.primary }}>PHASE 1</span>
                  <div className="flex-1 h-px" style={{ background: C.border }} />
                </div>
                {MOCK_TASKS.filter(t => t.phase === 1).map((t, i) => (
                  <TaskItem key={i} name={t.name} status={t.status} progress={t.progress} />
                ))}
                <div className="flex items-center gap-2 py-2 px-3 mt-2">
                  <span className="font-mono text-[10px] tracking-wider" style={{ color: C.primary }}>PHASE 2</span>
                  <div className="flex-1 h-px" style={{ background: C.border }} />
                </div>
                {MOCK_TASKS.filter(t => t.phase === 2).map((t, i) => (
                  <TaskItem key={i} name={t.name} status={t.status} progress={t.progress} />
                ))}
              </>
            ) : (
              <div className="py-8 text-center">
                <HiOutlineSquare3Stack3D className="w-8 h-8 mx-auto mb-2" style={{ color: C.fgDim }} />
                <p className="font-sans text-sm" style={{ color: C.fgDim }}>No tasks yet. Execute a command to begin.</p>
              </div>
            )}
          </div>

          {/* Bottom actions */}
          <div className="flex items-center gap-2 mt-4 pt-3 border-t" style={{ borderColor: C.border }}>
            <button className="flex items-center gap-1.5 px-3 py-1.5 border text-xs font-sans transition-opacity hover:opacity-80" style={{ borderColor: C.border, color: C.fgDim }}>
              <HiOutlinePlus className="w-3 h-3" />
              Add Task
            </button>
            <button className="flex items-center gap-1.5 px-3 py-1.5 border text-xs font-sans transition-opacity hover:opacity-80" style={{ borderColor: C.border, color: C.fgDim }}>
              <HiOutlineEye className="w-3 h-3" />
              Share
            </button>
          </div>
        </div>
      </div>

      {/* Right Column - Building Sanctum */}
      <div className="flex-1 flex flex-col gap-4 min-w-0">
        <div className="border flex-1 flex flex-col" style={{ background: C.card, borderColor: C.border }}>
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: C.border }}>
            <div className="flex items-center gap-2">
              <HiOutlineCodeBracket className="w-4 h-4" style={{ color: C.primary }} />
              <span className="font-serif text-sm tracking-wider" style={{ color: C.fg }}>BUILDING SANCTUM</span>
            </div>
          </div>

          {/* Tabs */}
          <div className="flex items-center border-b" style={{ borderColor: C.border }}>
            {tabs.map(tab => (
              <button
                key={tab}
                className="flex items-center gap-1.5 px-4 py-2 font-mono text-xs border-r transition-colors"
                style={{ borderColor: C.border, background: activeTab === tab ? C.popover : 'transparent', color: activeTab === tab ? C.fg : C.fgDim }}
                onClick={() => setActiveTab(tab)}
              >
                <FiFile className="w-3 h-3" />
                {tab}
              </button>
            ))}
          </div>

          {/* Editor area */}
          <div className="flex flex-1 overflow-hidden">
            {/* File tree */}
            <div className="w-[35%] border-r overflow-y-auto py-2 shrink-0" style={{ borderColor: C.border, background: `${C.bg}` }}>
              <div className="px-3 py-1 mb-1">
                <span className="font-mono text-[10px] tracking-wider uppercase" style={{ color: C.fgDim }}>Explorer</span>
              </div>
              {sampleData ? MOCK_FILES.map((node, i) => (
                <FileTreeItem key={i} node={node} depth={0} activeFile={activeFile} onSelect={setActiveFile} />
              )) : (
                <div className="px-3 py-4 text-center">
                  <span className="font-sans text-xs" style={{ color: C.fgDim }}>No files</span>
                </div>
              )}
            </div>

            {/* Code editor */}
            <div className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed" style={{ background: C.bg }}>
              {sampleData ? renderHighlightedCode(MOCK_CODE) : (
                <div className="flex items-center justify-center h-full">
                  <span className="font-sans text-sm" style={{ color: C.fgDim }}>Enter a build command below</span>
                </div>
              )}
            </div>
          </div>

          {/* Live Preview */}
          <div className="border-t p-3" style={{ borderColor: C.border, background: C.popover }}>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <HiOutlineEye className="w-3.5 h-3.5" style={{ color: C.primary }} />
                <span className="font-mono text-[10px] tracking-wider" style={{ color: C.primary }}>LIVE PREVIEW</span>
              </div>
              <div className="flex items-center gap-2">
                <StatusDot active={true} />
                <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>3 online</span>
              </div>
            </div>
            {sampleData ? (
              <div className="p-3 border text-xs font-sans" style={{ borderColor: C.border, background: C.card, color: C.fgDim }}>
                API Gateway responding on port 3000 -- all routes authenticated
              </div>
            ) : (
              <div className="p-3 border text-xs font-sans" style={{ borderColor: C.border, background: C.card, color: C.fgDim }}>
                Awaiting build output...
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-4 py-2 border-t" style={{ borderColor: C.border }}>
            <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>GPT-4.1</span>
            <div className="flex items-center gap-1">
              <HiOutlineShieldCheck className="w-3 h-3" style={{ color: C.success }} />
              <span className="font-mono text-[10px]" style={{ color: C.success }}>AES-256</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── Life Mode ───────────────────────────────────────────────────────────────

function LifeMode({ sampleData, heartbeatActive, heartbeatLoading, onToggleHeartbeat }: {
  sampleData: boolean
  heartbeatActive: boolean
  heartbeatLoading: boolean
  onToggleHeartbeat: () => void
}) {
  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="relative">
            {heartbeatActive ? (
              <HiHeart className="w-6 h-6 animate-pulse" style={{ color: C.primary }} />
            ) : (
              <HiOutlineHeart className="w-6 h-6" style={{ color: C.fgDim }} />
            )}
          </div>
          <div>
            <h2 className="font-serif text-lg tracking-wider" style={{ color: C.fg }}>LIFE MODE</h2>
            <p className="font-sans text-xs" style={{ color: C.fgDim }}>Autonomous Life Agent</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="flex items-center gap-2 px-4 py-2 border font-sans text-xs tracking-wider transition-all hover:opacity-80 disabled:opacity-50"
            style={{
              borderColor: heartbeatActive ? C.success : C.border,
              background: heartbeatActive ? `${C.success}11` : 'transparent',
              color: heartbeatActive ? C.success : C.fgDim,
            }}
            onClick={onToggleHeartbeat}
            disabled={heartbeatLoading}
          >
            {heartbeatLoading ? (
              <BiLoaderAlt className="w-3.5 h-3.5 animate-spin" />
            ) : heartbeatActive ? (
              <HiOutlinePause className="w-3.5 h-3.5" />
            ) : (
              <HiOutlinePlay className="w-3.5 h-3.5" />
            )}
            <StatusDot active={heartbeatActive} pulse />
            {heartbeatActive ? 'ACTIVE' : 'PAUSED'}
          </button>
          <HiOutlineCog6Tooth className="w-5 h-5 cursor-pointer hover:opacity-70 transition-opacity" style={{ color: C.fgDim }} />
        </div>
      </div>

      {/* Stats Row */}
      <div className="flex gap-3">
        <MetricCard icon={<HiOutlineHeart className="w-4 h-4" />} value="30min" label="Interval" />
        <MetricCard icon={<HiOutlineCheck className="w-4 h-4" />} value={sampleData ? '47' : '0'} label="Tasks Done" />
        <MetricCard icon={<HiOutlineBolt className="w-4 h-4" />} value={sampleData ? '3' : '0'} label="Running" />
        <MetricCard icon={<HiOutlineGlobeAlt className="w-4 h-4" />} value={sampleData ? '6' : '0'} label="Connected" />
      </div>

      {/* Two-column body */}
      <div className="flex gap-4">
        {/* Left - Task Queue */}
        <div className="w-1/2 border" style={{ background: C.card, borderColor: C.border }}>
          <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: C.border }}>
            <div className="flex items-center gap-2">
              <HiOutlineSquare3Stack3D className="w-4 h-4" style={{ color: C.primary }} />
              <span className="font-serif text-sm tracking-wider" style={{ color: C.fg }}>TASK QUEUE</span>
            </div>
            <span className="font-mono text-[10px] px-1.5 py-0.5" style={{ background: C.muted, color: C.fgDim }}>
              {sampleData ? '6' : '0'}
            </span>
          </div>

          <div className="divide-y" style={{ borderColor: C.border }}>
            {sampleData ? MOCK_LIFE_TASKS.map((task, i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-2.5" style={{ borderColor: C.border }}>
                {task.status === 'completed' ? (
                  <HiOutlineCheck className="w-4 h-4 shrink-0" style={{ color: C.success }} />
                ) : task.status === 'running' ? (
                  <BiLoaderAlt className="w-4 h-4 shrink-0 animate-spin" style={{ color: C.primary }} />
                ) : task.status === 'scheduled' ? (
                  <HiOutlineClock className="w-4 h-4 shrink-0" style={{ color: C.primaryDim }} />
                ) : (
                  <span className="w-4 h-4 shrink-0 rounded-full border" style={{ borderColor: C.fgDim }} />
                )}
                <span className="flex-1 font-sans text-sm" style={{ color: task.status === 'completed' ? C.fgDim : C.fg }}>{task.name}</span>
                <span className="font-mono text-[10px] shrink-0" style={{ color: task.status === 'running' ? C.primary : C.fgDim }}>{task.time}</span>
              </div>
            )) : (
              <div className="py-8 text-center">
                <HiOutlineClock className="w-8 h-8 mx-auto mb-2" style={{ color: C.fgDim }} />
                <p className="font-sans text-sm" style={{ color: C.fgDim }}>No tasks queued. Send a command to begin.</p>
              </div>
            )}
          </div>
        </div>

        {/* Right - Skills + Activity */}
        <div className="w-1/2 flex flex-col gap-4">
          {/* Active Skills */}
          <div className="border" style={{ background: C.card, borderColor: C.border }}>
            <div className="flex items-center gap-2 px-4 py-3 border-b" style={{ borderColor: C.border }}>
              <HiOutlineBolt className="w-4 h-4" style={{ color: C.primary }} />
              <span className="font-serif text-sm tracking-wider" style={{ color: C.fg }}>ACTIVE SKILLS</span>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3">
              {MOCK_SKILLS.map((skill, i) => {
                const Icon = skill.icon
                return (
                  <div key={i} className="flex items-center gap-2 p-2 border" style={{ borderColor: C.border, background: skill.active ? `${C.success}08` : 'transparent', opacity: skill.active ? 1 : 0.5 }}>
                    <Icon className="w-3.5 h-3.5" style={{ color: skill.active ? C.success : C.fgDim }} />
                    <span className="font-sans text-xs" style={{ color: skill.active ? C.fg : C.fgDim }}>{skill.name}</span>
                    <StatusDot active={skill.active} />
                  </div>
                )
              })}
            </div>
          </div>

          {/* Recent Activity */}
          <div className="border flex-1" style={{ background: C.card, borderColor: C.border }}>
            <div className="flex items-center gap-2 px-4 py-3 border-b" style={{ borderColor: C.border }}>
              <FiActivity className="w-4 h-4" style={{ color: C.primary }} />
              <span className="font-serif text-sm tracking-wider" style={{ color: C.fg }}>RECENT ACTIVITY</span>
            </div>
            <div className="divide-y" style={{ borderColor: C.border }}>
              {sampleData ? MOCK_ACTIVITY.map((a, i) => (
                <div key={i} className="flex items-center gap-3 px-4 py-2" style={{ borderColor: C.border }}>
                  <span className="font-mono text-[10px] shrink-0" style={{ color: C.primary }}>{a.time}</span>
                  <HiOutlineChevronRight className="w-3 h-3 shrink-0" style={{ color: C.fgDim }} />
                  <span className="font-sans text-xs" style={{ color: C.fgDim }}>{a.text}</span>
                </div>
              )) : (
                <div className="py-6 text-center">
                  <span className="font-sans text-xs" style={{ color: C.fgDim }}>No recent activity</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Security Footer */}
      <div className="flex items-center justify-center gap-3 py-2">
        <HiOutlineShieldCheck className="w-3.5 h-3.5" style={{ color: C.success }} />
        <span className="font-mono text-[10px] tracking-wider" style={{ color: C.fgDim }}>System Verified</span>
        <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>|</span>
        <span className="font-mono text-[10px] tracking-wider" style={{ color: C.fgDim }}>All Channels Encrypted</span>
      </div>
    </div>
  )
}

// ─── Builder Result Display ──────────────────────────────────────────────────

function BuilderResultDisplay({ data }: { data: BuilderResponse }) {
  const [copied, setCopied] = useState(false)

  const handleCopy = useCallback(() => {
    if (data?.code) {
      navigator.clipboard.writeText(data.code).then(() => {
        setCopied(true)
        const timer = setTimeout(() => setCopied(false), 2000)
        return () => clearTimeout(timer)
      }).catch(() => {})
    }
  }, [data?.code])

  return (
    <div className="space-y-4">
      {/* Overview */}
      {(data?.overview ?? '') && (
        <div className="flex items-start gap-2">
          <HiOutlineCheck className="w-4 h-4 mt-0.5 shrink-0" style={{ color: C.success }} />
          <div className="flex-1">
            <span className="font-mono text-[10px] tracking-wider block mb-1" style={{ color: C.primary }}>OVERVIEW</span>
            <p className="font-sans text-sm leading-relaxed" style={{ color: C.fg }}>{data.overview}</p>
          </div>
        </div>
      )}

      {/* Language Badge */}
      {(data?.language ?? '') && (
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] px-2 py-0.5" style={{ background: C.muted, color: C.primary }}>{data.language}</span>
        </div>
      )}

      {/* Code Block */}
      {(data?.code ?? '') && (
        <div className="border" style={{ borderColor: C.border }}>
          <div className="flex items-center justify-between px-3 py-2 border-b" style={{ borderColor: C.border, background: C.popover }}>
            <span className="font-mono text-[10px] tracking-wider" style={{ color: C.fgDim }}>OUTPUT</span>
            <button className="flex items-center gap-1 px-2 py-0.5 border font-mono text-[10px] transition-opacity hover:opacity-80" style={{ borderColor: C.border, color: copied ? C.success : C.fgDim }} onClick={handleCopy}>
              {copied ? <HiOutlineCheck className="w-3 h-3" /> : <HiOutlineDocumentText className="w-3 h-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <div className="p-4 overflow-x-auto font-mono text-xs leading-relaxed" style={{ background: C.bg }}>
            {renderHighlightedCode(data.code)}
          </div>
        </div>
      )}

      {/* Explanation */}
      {(data?.explanation ?? '') && (
        <div>
          <span className="font-mono text-[10px] tracking-wider block mb-2" style={{ color: C.primary }}>EXPLANATION</span>
          {renderMarkdown(data.explanation)}
        </div>
      )}

      {/* Suggestions */}
      {Array.isArray(data?.suggestions) && data.suggestions.length > 0 && (
        <div>
          <span className="font-mono text-[10px] tracking-wider block mb-2" style={{ color: C.primary }}>SUGGESTIONS</span>
          <div className="flex flex-wrap gap-2">
            {data.suggestions.map((s, i) => (
              <span key={i} className="font-sans text-xs px-3 py-1 border" style={{ borderColor: C.border, color: C.fgDim, background: C.secondary }}>
                {s}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Life Result Display ─────────────────────────────────────────────────────

function LifeResultDisplay({ data }: { data: LifeResponse }) {
  return (
    <div className="space-y-4">
      {/* Summary */}
      {(data?.summary ?? '') && (
        <div className="flex items-start gap-2">
          <HiOutlineCheck className="w-4 h-4 mt-0.5 shrink-0" style={{ color: C.success }} />
          <div className="flex-1">
            <span className="font-mono text-[10px] tracking-wider block mb-1" style={{ color: C.primary }}>SUMMARY</span>
            {renderMarkdown(data.summary)}
          </div>
        </div>
      )}

      {/* Tasks */}
      {Array.isArray(data?.tasks) && data.tasks.length > 0 && (
        <div>
          <span className="font-mono text-[10px] tracking-wider block mb-2" style={{ color: C.primary }}>TASKS</span>
          <div className="space-y-1">
            {data.tasks.map((task, i) => (
              <div key={i} className="flex items-center gap-3 p-2 border" style={{ borderColor: C.border, background: C.secondary }}>
                <span className="font-sans text-sm flex-1" style={{ color: C.fg }}>{task?.name ?? ''}</span>
                <span className="font-mono text-[10px] px-1.5 py-0.5" style={{ background: (task?.status ?? '').toLowerCase() === 'completed' ? `${C.success}22` : C.muted, color: (task?.status ?? '').toLowerCase() === 'completed' ? C.success : C.fgDim }}>{task?.status ?? ''}</span>
                {(task?.confidence ?? 0) > 0 && (
                  <div className="w-16 h-1.5" style={{ background: C.muted }}>
                    <div className="h-full" style={{ width: `${Math.min(task.confidence, 100)}%`, background: (task.confidence ?? 0) >= 80 ? C.success : C.primary }} />
                  </div>
                )}
                <span className="font-mono text-[10px]" style={{ color: C.fgDim }}>{task?.estimated_time ?? ''}</span>
                {task?.auto_queue && (
                  <HiOutlineArrowPath className="w-3 h-3" style={{ color: C.primary }} />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Execution Plan */}
      {(data?.execution_plan ?? '') && (
        <div>
          <span className="font-mono text-[10px] tracking-wider block mb-2" style={{ color: C.primary }}>EXECUTION PLAN</span>
          {renderMarkdown(data.execution_plan)}
        </div>
      )}

      {/* Next Heartbeat Tasks */}
      {Array.isArray(data?.next_heartbeat_tasks) && data.next_heartbeat_tasks.length > 0 && (
        <div>
          <span className="font-mono text-[10px] tracking-wider block mb-2" style={{ color: C.primary }}>NEXT HEARTBEAT</span>
          <div className="flex flex-wrap gap-2">
            {data.next_heartbeat_tasks.map((t, i) => (
              <span key={i} className="flex items-center gap-1.5 font-sans text-xs px-3 py-1 border" style={{ borderColor: C.border, color: C.fg, background: `${C.primary}11` }}>
                <HiOutlineClock className="w-3 h-3" style={{ color: C.primary }} />
                {t}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Platforms */}
      {Array.isArray(data?.platforms_involved) && data.platforms_involved.length > 0 && (
        <div>
          <span className="font-mono text-[10px] tracking-wider block mb-2" style={{ color: C.primary }}>PLATFORMS</span>
          <div className="flex flex-wrap gap-2">
            {data.platforms_involved.map((p, i) => (
              <span key={i} className="font-mono text-[10px] px-2 py-0.5 border" style={{ borderColor: C.border, color: C.fgDim }}>{p}</span>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Agent Info ──────────────────────────────────────────────────────────────

function AgentInfo({ activeAgentId }: { activeAgentId: string | null }) {
  const agents = [
    { id: BUILDER_AGENT_ID, name: 'Builder Agent', purpose: 'Code generation, architecture, planning' },
    { id: LIFE_AGENT_ID, name: 'Life Agent', purpose: 'Autonomous task orchestration, scheduling' },
  ]

  return (
    <div className="border mt-4 p-3" style={{ background: C.card, borderColor: C.border }}>
      <span className="font-mono text-[10px] tracking-wider block mb-2" style={{ color: C.fgDim }}>AGENTS</span>
      <div className="flex gap-4">
        {agents.map(a => (
          <div key={a.id} className="flex items-center gap-2">
            <StatusDot active={activeAgentId === a.id} pulse={activeAgentId === a.id} />
            <div>
              <span className="font-sans text-xs font-medium block" style={{ color: activeAgentId === a.id ? C.primary : C.fg }}>{a.name}</span>
              <span className="font-sans text-[10px]" style={{ color: C.fgDim }}>{a.purpose}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Main Page ───────────────────────────────────────────────────────────────

export default function Page() {
  const [mode, setMode] = useState<string>('builder')
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [sampleData, setSampleData] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState('')
  const [statusMsg, setStatusMsg] = useState('')

  // Response state
  const [builderResult, setBuilderResult] = useState<BuilderResponse | null>(null)
  const [lifeResult, setLifeResult] = useState<LifeResponse | null>(null)

  // Heartbeat state
  const [heartbeatActive, setHeartbeatActive] = useState(true)
  const [heartbeatLoading, setHeartbeatLoading] = useState(false)

  const inputRef = useRef<HTMLTextAreaElement>(null)

  // Fetch schedule status on mount
  useEffect(() => {
    async function fetchScheduleStatus() {
      try {
        const res = await listSchedules({ agentId: LIFE_AGENT_ID })
        if (res.success && Array.isArray(res.schedules)) {
          const sched = res.schedules.find(s => s.id === LIFE_SCHEDULE_ID)
          if (sched) {
            setHeartbeatActive(sched.is_active)
          }
        }
      } catch {
        // Silently fail - default to active
      }
    }
    fetchScheduleStatus()
  }, [])

  // Toggle heartbeat
  const handleToggleHeartbeat = useCallback(async () => {
    setHeartbeatLoading(true)
    setErrorMsg('')
    setStatusMsg('')
    try {
      if (heartbeatActive) {
        const res = await pauseSchedule(LIFE_SCHEDULE_ID)
        if (res.success) {
          setStatusMsg('Heartbeat paused')
        } else {
          setErrorMsg(res.error || 'Failed to pause heartbeat')
        }
      } else {
        const res = await resumeSchedule(LIFE_SCHEDULE_ID)
        if (res.success) {
          setStatusMsg('Heartbeat resumed')
        } else {
          setErrorMsg(res.error || 'Failed to resume heartbeat')
        }
      }
      // Refresh schedule list to sync UI
      const refreshRes = await listSchedules({ agentId: LIFE_AGENT_ID })
      if (refreshRes.success && Array.isArray(refreshRes.schedules)) {
        const sched = refreshRes.schedules.find(s => s.id === LIFE_SCHEDULE_ID)
        if (sched) {
          setHeartbeatActive(sched.is_active)
        }
      }
    } catch {
      setErrorMsg('Network error toggling heartbeat')
    }
    setHeartbeatLoading(false)
  }, [heartbeatActive])

  // Execute command
  const handleExecute = useCallback(async () => {
    const msg = input.trim()
    if (!msg || loading) return

    setLoading(true)
    setErrorMsg('')
    setStatusMsg('')
    setBuilderResult(null)
    setLifeResult(null)

    const agentId = mode === 'builder' ? BUILDER_AGENT_ID : LIFE_AGENT_ID
    setActiveAgentId(agentId)

    try {
      const result = await callAIAgent(msg, agentId)
      if (result.success && result?.response?.result) {
        const data = result.response.result
        if (mode === 'builder') {
          setBuilderResult({
            overview: data?.overview ?? '',
            code: data?.code ?? '',
            language: data?.language ?? '',
            explanation: data?.explanation ?? '',
            suggestions: Array.isArray(data?.suggestions) ? data.suggestions : [],
          })
        } else {
          setLifeResult({
            summary: data?.summary ?? '',
            tasks: Array.isArray(data?.tasks) ? data.tasks : [],
            execution_plan: data?.execution_plan ?? '',
            next_heartbeat_tasks: Array.isArray(data?.next_heartbeat_tasks) ? data.next_heartbeat_tasks : [],
            platforms_involved: Array.isArray(data?.platforms_involved) ? data.platforms_involved : [],
          })
        }
        setStatusMsg('Command executed successfully')
      } else {
        setErrorMsg(result?.error ?? result?.response?.message ?? 'Agent returned an error')
      }
    } catch {
      setErrorMsg('Network error. Please try again.')
    }

    setActiveAgentId(null)
    setLoading(false)
  }, [input, loading, mode])

  // Keyboard shortcut
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault()
        handleExecute()
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [handleExecute])

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col font-sans" style={{ background: C.bg, color: C.fg }}>
        <TopBar mode={mode} setMode={setMode} heartbeatActive={heartbeatActive} />

        {/* Main Content */}
        <main className="flex-1 px-6 pt-16 pb-14">
          {/* Sample Data Toggle */}
          <div className="flex items-center justify-end mb-4">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <span className="font-mono text-[10px] tracking-wider" style={{ color: C.fgDim }}>SAMPLE DATA</span>
              <button
                className="relative w-9 h-5 rounded-full transition-colors"
                style={{ background: sampleData ? C.primary : C.muted }}
                onClick={() => setSampleData(!sampleData)}
                role="switch"
                aria-checked={sampleData}
              >
                <span
                  className="absolute top-0.5 w-4 h-4 rounded-full transition-transform"
                  style={{
                    background: sampleData ? C.bg : C.fgDim,
                    left: sampleData ? '18px' : '2px',
                  }}
                />
              </button>
            </label>
          </div>

          {/* Mode Content */}
          {mode === 'builder' ? (
            <BuilderMode sampleData={sampleData} />
          ) : (
            <LifeMode
              sampleData={sampleData}
              heartbeatActive={heartbeatActive}
              heartbeatLoading={heartbeatLoading}
              onToggleHeartbeat={handleToggleHeartbeat}
            />
          )}

          {/* Input Bar */}
          <div className="mt-4 border flex items-end" style={{ background: C.card, borderColor: C.border }}>
            <div className="flex items-center px-3 py-3">
              {mode === 'builder' ? (
                <FiTerminal className="w-4 h-4" style={{ color: C.primary }} />
              ) : (
                <HiOutlineHeart className="w-4 h-4" style={{ color: C.primary }} />
              )}
            </div>
            <textarea
              ref={inputRef}
              className="flex-1 py-3 pr-3 bg-transparent font-sans text-sm resize-none outline-none placeholder-opacity-50"
              style={{ color: C.fg, minHeight: '44px', maxHeight: '120px' }}
              placeholder={mode === 'builder' ? 'Enter build command... (Ctrl+Enter to execute)' : 'Enter life command... (Ctrl+Enter to execute)'}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              rows={1}
              disabled={loading}
              onInput={(e) => {
                const target = e.target as HTMLTextAreaElement
                target.style.height = 'auto'
                target.style.height = Math.min(target.scrollHeight, 120) + 'px'
              }}
            />
            <div className="px-3 py-2.5">
              <button
                className="flex items-center gap-2 px-5 py-2 font-sans text-xs tracking-wider font-medium transition-all hover:opacity-90 disabled:opacity-50"
                style={{
                  background: `linear-gradient(to right, ${C.primary}, ${C.accent})`,
                  color: C.bg,
                }}
                onClick={handleExecute}
                disabled={loading || !input.trim()}
              >
                {loading ? (
                  <>
                    <BiLoaderAlt className="w-3.5 h-3.5 animate-spin" />
                    PROCESSING...
                  </>
                ) : (
                  <>
                    <HiOutlineBolt className="w-3.5 h-3.5" />
                    EXECUTE
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Status / Error messages */}
          {errorMsg && (
            <div className="mt-3 flex items-center gap-2 px-3 py-2 border" style={{ borderColor: C.error, background: `${C.error}11` }}>
              <HiOutlineXMark className="w-4 h-4 shrink-0" style={{ color: C.error }} />
              <span className="font-sans text-sm" style={{ color: C.error }}>{errorMsg}</span>
            </div>
          )}
          {statusMsg && !errorMsg && (
            <div className="mt-3 flex items-center gap-2 px-3 py-2 border" style={{ borderColor: C.success, background: `${C.success}11` }}>
              <HiOutlineCheck className="w-4 h-4 shrink-0" style={{ color: C.success }} />
              <span className="font-sans text-sm" style={{ color: C.success }}>{statusMsg}</span>
            </div>
          )}

          {/* Result Display */}
          {(builderResult || lifeResult) && (
            <div className="mt-4 border p-4" style={{ background: C.card, borderColor: C.border }}>
              <div className="flex items-center gap-2 mb-4">
                <HiOutlineSparkles className="w-4 h-4" style={{ color: C.primary }} />
                <span className="font-serif text-sm tracking-wider" style={{ color: C.fg }}>RESPONSE</span>
              </div>
              {builderResult && <BuilderResultDisplay data={builderResult} />}
              {lifeResult && <LifeResultDisplay data={lifeResult} />}
            </div>
          )}

          {/* Agent Info */}
          <AgentInfo activeAgentId={activeAgentId} />
        </main>

        <BottomBar heartbeatActive={heartbeatActive} />
      </div>
    </ErrorBoundary>
  )
}
