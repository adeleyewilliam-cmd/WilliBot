
import {
  useEffect,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
  isValidElement,
} from 'react'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeHighlight from 'rehype-highlight'
import rehypeKatex from 'rehype-katex'

import {
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  MessageSquare,
  Settings,
  Sparkles,
  Paperclip,
  Mic,
  Send,
  ChevronDown,
  Bot,
  Code2,
  Globe,
  Zap,
  MoreHorizontal,
  CircleHelp,
  Sun,
  Trash2,
  Loader2,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react'

import ProjectExplorer from './components/ProjectExplorer'

import 'highlight.js/styles/github-dark.css'
import 'katex/dist/katex.min.css'

const API = 'http://127.0.0.1:8000'

type Message = {
  id: number
  role: 'user' | 'assistant'
  content: string
}

type Conversation = {
  id: string
  title: string
  created_at: string
  updated_at: string
}

const models = [
  'Nemotron 3.5 Lightning',
  'GLM',
  'GPT',
  'Auto Select',
]

const suggestions = [
  {
    icon: Code2,
    title: 'Write and debug code',
    description: 'Build software, solve errors and understand code.',
  },
  {
    icon: Globe,
    title: 'Research something',
    description: 'Explore ideas, technology and the world.',
  },
  {
    icon: Zap,
    title: 'Analyse information',
    description: 'Understand data and discover useful insights.',
  },
]

// ------------------------------------------------
// CODE BLOCK WITH COPY BUTTON
// ------------------------------------------------

function extractCodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node)
  }

  if (Array.isArray(node)) {
    return node.map(extractCodeText).join('')
  }

  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractCodeText(node.props.children)
  }

  return ''
}

function CodeBlock({ children }: { children: ReactNode }) {
  const [copied, setCopied] = useState(false)

  const codeElement = Array.isArray(children)
    ? children.find((child) => isValidElement(child))
    : children

  let language = 'code'
  let codeText = extractCodeText(children)

  if (
    isValidElement<{
      className?: string
      children?: ReactNode
    }>(codeElement)
  ) {
    const className = codeElement.props.className || ''
    const languageMatch = className.match(/language-([\w-]+)/)

    if (languageMatch) {
      language = languageMatch[1]
    }

    codeText = extractCodeText(codeElement.props.children)
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(codeText)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch (error) {
      console.error('Could not copy code:', error)
    }
  }

  return (
    <div className="code-block my-5 overflow-hidden rounded-xl border border-white/10 bg-[#080b13]">
      <div className="flex items-center justify-between border-b border-white/[0.07] bg-white/[0.035] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Code2 size={14} className="text-violet-300" />
          <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            {language}
          </span>
        </div>

        <button
          type="button"
          onClick={copyCode}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] text-slate-400 transition hover:bg-white/10 hover:text-white"
          title="Copy code"
        >
          {copied ? (
            <>
              <Check size={13} className="text-emerald-400" />
              <span className="text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy size={13} />
              Copy code
            </>
          )}
        </button>
      </div>

      <pre className="overflow-x-auto p-4 text-[12px] leading-6">
        {children}
      </pre>
    </div>
  )
}

// ------------------------------------------------
// MARKDOWN MESSAGE RENDERER
// ------------------------------------------------

function normalizeMath(content: string): string {
  // Leave fenced and inline code untouched.
  const segments = content.split(
    /(```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)|`+[^`\n]*`+)/g
  )
  return segments.map((segment, index) => {
    if (index % 2 === 1) return segment
    return segment
      .replace(/\\\[([\s\S]*?)\\\]/g,
        (_, equation: string) => '\n\n$$\n' + equation.trim() + '\n$$\n\n')
      .replace(/\\\(([^\n]*?)\\\)/g,
        (_, equation: string) => '$' + equation.trim() + '$')
  }).join('')
}

function MarkdownMessage({ content }: { content: string }) {
  return (
    <div className="markdown-content min-w-0">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex, rehypeHighlight]}
        components={{
          pre: ({ children }) => (
            <CodeBlock>{children}
                          </CodeBlock>
          ),

          code: ({ className, children }) => {
            if (className) {
              return (
                <code className={className}>
                  {children}
                </code>
              )
            }

            return (
              <code className="inline-code">
                {children}
              </code>
            )
          },

          h1: ({ children }) => (
            <h1 className="mb-4 mt-7 text-2xl font-bold text-white">
              {children}
            </h1>
          ),

          h2: ({ children }) => (
            <h2 className="mb-3 mt-6 text-xl font-semibold text-white">
              {children}
            </h2>
          ),

          h3: ({ children }) => (
            <h3 className="mb-3 mt-5 text-lg font-semibold text-slate-100">
              {children}
            </h3>
          ),

          p: ({ children }) => (
            <p className="mb-4 leading-7 text-slate-300">
              {children}
            </p>
          ),

          ul: ({ children }) => (
            <ul className="mb-4 ml-6 list-disc space-y-2 text-slate-300">
              {children}
            </ul>
          ),

          ol: ({ children }) => (
            <ol className="mb-4 ml-6 list-decimal space-y-2 text-slate-300">
              {children}
            </ol>
          ),

          li: ({ children }) => (
            <li className="pl-1 leading-7">
              {children}
            </li>
          ),

          blockquote: ({ children }) => (
            <blockquote className="my-4 border-l-2 border-violet-400/60 pl-4 text-slate-400">
              {children}
            </blockquote>
          ),

          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-violet-300 underline decoration-violet-400/30 underline-offset-4 hover:text-violet-200"
            >
              {children}
              <ExternalLink
                size={11}
                className="ml-1 inline-block"
              />
            </a>
          ),

          table: ({ children }) => (
            <div className="my-5 overflow-x-auto rounded-xl border border-white/10">
              <table className="w-full border-collapse text-left text-xs">
                {children}
              </table>
            </div>
          ),

          thead: ({ children }) => (
            <thead className="bg-white/[0.06] text-slate-100">
              {children}
            </thead>
          ),

          th: ({ children }) => (
            <th className="border-b border-white/10 px-4 py-3 font-semibold">
              {children}
            </th>
          ),

          td: ({ children }) => (
            <td className="border-b border-white/[0.06] px-4 py-3 text-slate-300">
              {children}
            </td>
          ),

          hr: () => (
            <hr className="my-6 border-white/10" />
          ),

          strong: ({ children }) => (
            <strong className="font-semibold text-white">
              {children}
            </strong>
          ),

          img: ({ src, alt }) => (
            <img
              src={src}
              alt={alt || ''}
              loading="lazy"
              className="my-4 max-h-[420px] max-w-full rounded-xl object-contain"
            />
          ),
        }}
      >
        {normalizeMath(content)}
      </ReactMarkdown>
    </div>
  )
}

// ==================================================
// MAIN APPLICATION
// ==================================================

function App() {
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [selectedModel, setSelectedModel] = useState(models[0])
  const [modelMenuOpen, setModelMenuOpen] = useState(false)

  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<Message[]>([])

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedConversationId, setSelectedConversationId] =
    useState<string | null>(null)

  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingHistory, setIsLoadingHistory] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  // LOAD CONVERSATIONS

  async function loadConversations() {
    try {
      const response = await fetch(`${API}/api/conversations`)

      if (!response.ok) {
        throw new Error('Could not load conversation history')
      }

      const data: Conversation[] = await response.json()
      setConversations(data)
    } catch (error) {
      console.error('Conversation history error:', error)
      setErrorMessage(
        'Could not load saved conversations. Check your Python backend.'
      )
    }
  }

  useEffect(() => {
    loadConversations()
  }, [])

  // NEW CHAT

  function startNewChat() {
    if (isLoading) return

    setMessages([])
    setInput('')
    setSelectedConversationId(null)
    setErrorMessage('')
  }

  // CREATE CONVERSATION

  async function createConversation(title: string) {
    const response = await fetch(`${API}/api/conversations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: title.slice(0, 60) || 'New conversation',
      }),
    })

    if (!response.ok) {
      throw new Error('Could not create conversation')
    }

    const conversation: Conversation = await response.json()
    setSelectedConversationId(conversation.id)

    return conversation.id
  }

  // OPEN CONVERSATION

  async function openConversation(conversationId: string) {
    if (isLoading || isLoadingHistory) return

    setIsLoadingHistory(true)
    setErrorMessage('')

    try {
      const response = await fetch(
        `${API}/api/conversations/${conversationId}/messages`
      )

      if (!response.ok) {
        throw new Error('Could not retrieve this conversation')
      }

      const data = await response.json()

      const restoredMessages: Message[] = data.map(
        (message: {
          id: number
          role: 'user' | 'assistant'
          content: string
        }) => ({
          id: message.id,
          role: message.role,
          content: message.content,
        })
      )

      setMessages(restoredMessages)
      setSelectedConversationId(conversationId)
      setInput('')
    } catch (error) {
      console.error('Open conversation error:', error)
      setErrorMessage('Unable to open this conversation.')
    } finally {
      setIsLoadingHistory(false)
    }
  }

  // DELETE CONVERSATION

  async function deleteConversation(
    event: MouseEvent<HTMLButtonElement>,
    conversationId: string
  ) {
    event.stopPropagation()

    if (isLoading) return

    const confirmed = window.confirm(
      'Delete this conversation permanently?'
    )

    if (!confirmed) return

    try {
      const response = await fetch(
        `${API}/api/conversations/${conversationId}`,
        {
          method: 'DELETE',
        }
      )

      if (!response.ok) {
        throw new Error('Could not delete conversation')
      }

      setConversations((previous) =>
        previous.filter(
          (conversation) => conversation.id !== conversationId
        )
      )

      if (selectedConversationId === conversationId) {
        setMessages([])
        setSelectedConversationId(null)
      }
    } catch (error) {
      console.error('Delete conversation error:', error)
      setErrorMessage('Could not delete this conversation.')
    }
  }

  // SEND MESSAGE AND STREAM RESPONSE

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedInput = input.trim()

    if (!trimmedInput || isLoading) return

    setErrorMessage('')
    setIsLoading(true)

    const userMessage: Message = {
      id: Date.now(),
      role: 'user',
      content: trimmedInput,
    }

    const assistantId = Date.now() + 1

    const assistantMessage: Message = {
      id: assistantId,
      role: 'assistant',
      content: '',
    }

    setMessages((previous) => [
      ...previous,
      userMessage,
      assistantMessage,
    ])

    setInput('')

    try {
      let conversationId = selectedConversationId

      if (!conversationId) {
        conversationId = await createConversation(trimmedInput)
      }

      const response = await fetch(`${API}/api/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: trimmedInput,
          session_id: conversationId,
        }),
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(errorText || 'The AI request failed.')
      }

      if (!response.body) {
        throw new Error('The server returned an empty response.')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()

      let fullResponse = ''

      while (true) {
        const { value, done } = await reader.read()

        if (done) break

        const chunk = decoder.decode(value, {
          stream: true,
        })

        fullResponse += chunk

        setMessages((previous) =>
          previous.map((message) =>
            message.id === assistantId
              ? { ...message, content: fullResponse }
              : message
          )
        )
      }

      const finalChunk = decoder.decode()

      if (finalChunk) {
        fullResponse += finalChunk

        setMessages((previous) =>
          previous.map((message) =>
            message.id === assistantId
              ? { ...message, content: fullResponse }
              : message
          )
        )
      }

      await loadConversations()
    } catch (error) {
      console.error('Chat error:', error)

      const message =
        error instanceof Error
          ? error.message
          : 'Something went wrong.'

      setErrorMessage(message)

      setMessages((previous) =>
        previous.filter(
          (item) =>
            item.id !== assistantId ||
            item.content.trim().length > 0
        )
      )
    } finally {
      setIsLoading(false)
    }
  }

  // ENTER TO SEND, SHIFT + ENTER FOR NEW LINE

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()

      const form = event.currentTarget.form

      if (form) {
        form.requestSubmit()
      }
    }
  }

  // SEARCH CONVERSATIONS

  function searchConversations() {
    const query = window.prompt('Search your conversations')

    if (query === null) return

    const term = query.trim().toLowerCase()

    if (!term) return

    const match = conversations.find((conversation) =>
      conversation.title.toLowerCase().includes(term)
    )

    if (match) {
      openConversation(match.id)
    } else {
      window.alert('No matching conversation was found.')
    }
  }

  // ==================================================
  // APPLICATION UI
  // ==================================================

  return (
    <div className="relative flex h-screen overflow-hidden bg-[#080b13] text-white">

      {/* BACKGROUND EFFECTS */}

      <div className="pointer-events-none absolute -left-40 -top-40 h-[500px] w-[500px] rounded-full bg-violet-600/[0.08] blur-[130px]" />

      <div className="pointer-events-none absolute -bottom-40 right-0 h-[500px] w-[500px] rounded-full bg-blue-600/[0.06] blur-[130px]" />

      {/* SIDEBAR */}

      {sidebarOpen && (
        <aside className="relative z-20 flex w-[270px] shrink-0 flex-col border-r border-white/[0.07] bg-[#0b0e17]/95">

          {/* BRAND */}

          <div className="flex h-[72px] items-center justify-between px-5">

            <div className="flex items-center gap-3">

              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-blue-600 shadow-lg shadow-violet-900/30">
                <Sparkles size={19} />
              </div>

              <div>
                <h1 className="text-[16px] font-bold tracking-tight">
                  WilliBot
                </h1>

                <p className="text-[10px] text-slate-500">
                  Personal AI assistant
                </p>
              </div>

            </div>

            <button
              onClick={() => setSidebarOpen(false)}
              className="rounded-lg p-2 text-slate-500 transition hover:bg-white/10 hover:text-white"
              title="Collapse sidebar"
            >
              <PanelLeftClose size={17} />
            </button>

          </div>

          {/* NEW CHAT */}

          <div className="px-4 pb-3">

            <button
              onClick={startNewChat}
              disabled={isLoading}
              className="flex w-full items-center gap-3 rounded-xl border border-white/10 bg-white/[0.055] px-4 py-3 text-sm font-medium transition hover:border-violet-400/30 hover:bg-violet-500/10 disabled:opacity-50"
            >
              <Plus size={17} className="text-violet-300" />
              New conversation
            </button>

          </div>

          {/* SEARCH */}

          <div className="px-4 pb-5">

            <button
              onClick={searchConversations}
              className="flex w-full items-center gap-3 rounded-xl px-4 py-2.5 text-sm text-slate-400 transition hover:bg-white/[0.05] hover:text-white"
            >
              <Search size={16} />
              Search conversations
            </button>

          </div>

          {/* CONVERSATION HISTORY */}

          <div className="flex-1 overflow-y-auto px-3">

            <div className="mb-3 flex items-center justify-between px-3">

              <span className="text-[10px] font-semibold uppercase tracking-[0.15em] text-slate-600">
                Recent conversations
              </span>

              <span className="text-[10px] text-slate-600">
                {conversations.length}
              </span>

            </div>

            <div className="space-y-1">

              {conversations.map((conversation) => (

                <div
                  key={conversation.id}
                  className={`group flex items-center gap-2 rounded-xl px-3 py-2 transition ${
                    selectedConversationId === conversation.id
                      ? 'bg-violet-500/10 text-violet-200'
                      : 'text-slate-400 hover:bg-white/[0.045] hover:text-white'
                  }`}
                >

                  <button
                    type="button"
                    onClick={() => openConversation(conversation.id)}
                    className="flex min-w-0 flex-1 items-center gap-2 py-1 text-left text-[12px]"
                  >
                    <MessageSquare
                      size={15}
                      className="shrink-0 opacity-60"
                    />

                    <span className="min-w-0 flex-1 truncate">
                      {conversation.title}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={(event) =>
                      deleteConversation(event, conversation.id)
                    }
                    className="shrink-0 rounded-md p-1 text-slate-600 opacity-0 transition hover:bg-red-500/10 hover:text-red-400 group-hover:opacity-100"
                    title="Delete conversation"
                  >
                    <Trash2 size={13} />
                  </button>

                </div>

              ))}

              {conversations.length === 0 && (
                <p className="px-3 py-4 text-xs text-slate-600">
                  Your conversations will appear here.
                </p>
              )}

            </div>

          </div>

          {/* SIDEBAR FOOTER */}

          <div className="border-t border-white/[0.07] p-4">

            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm text-slate-400 transition hover:bg-white/[0.05] hover:text-white"
            >
              <Settings size={16} />
              Settings
            </button>

            <div className="mt-3 flex items-center gap-3 rounded-xl bg-white/[0.035] p-3">

              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-blue-600 text-sm font-bold">
                W
              </div>

              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-200">
                  William
                </p>

                <p className="text-[10px] text-slate-500">
                  Personal workspace
                </p>
              </div>

              <MoreHorizontal
                size={17}
                className="ml-auto text-slate-500"
              />

            </div>

          </div>

        </aside>
      )}

      {/* MAIN CONTENT */}

      <main className="relative z-10 flex min-w-0 flex-1 flex-col">

        {/* TOP BAR */}

        <header className="flex h-[72px] shrink-0 items-center justify-between border-b border-white/[0.07] px-5 md:px-8">

          <div className="flex items-center gap-3">

            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-white/10 hover:text-white"
                title="Open sidebar"
              >
                <PanelLeftOpen size={19} />
              </button>
            )}

            <div className="relative">

              <button
                onClick={() => setModelMenuOpen(!modelMenuOpen)}
                className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2 text-xs text-slate-300 transition hover:bg-white/[0.07]"
              >
                <Bot size={15} className="text-violet-300" />

                {selectedModel}

                <ChevronDown size={14} className="text-slate-500" />
              </button>

              {modelMenuOpen && (
                <div className="absolute left-0 top-12 z-50 w-56 rounded-xl border border-white/10 bg-[#121725] p-2 shadow-2xl">

                  {models.map((model) => (
                    <button
                      type="button"
                      key={model}
                      onClick={() => {
                        setSelectedModel(model)
                        setModelMenuOpen(false)
                      }}
                      className={`flex w-full items-center rounded-lg px-3 py-2.5 text-left text-xs transition hover:bg-white/[0.06] ${
                        selectedModel === model
                          ? 'text-violet-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {model}
                    </button>
                  ))}

                </div>
              )}

            </div>

          </div>

          {/* RIGHT SIDE OF TOP BAR */}

          <div className="flex items-center gap-3">

            <ProjectExplorer />

            <div className="hidden items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-1.5 sm:flex">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />

              <span className="text-[10px] text-emerald-400">
                Local backend
              </span>
            </div>

            <button
              type="button"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-white/10 hover:text-white"
              title="Help"
            >
              <CircleHelp size={17} />
            </button>

            <button
              type="button"
              className="rounded-lg p-2 text-slate-500 transition hover:bg-white/10 hover:text-white"
              title="Appearance"
            >
              <Sun size={17} />
            </button>

          </div>

        </header>

        {/* CHAT AREA */}

        <div className="flex min-h-0 flex-1 flex-col">

          <div className="flex-1 overflow-y-auto">

            {isLoadingHistory ? (
              <div className="flex h-full items-center justify-center">
                <Loader2
                  size={25}
                  className="animate-spin text-violet-400"
                />
              </div>
            ) : messages.length === 0 ? (

              <div className="mx-auto flex min-h-full max-w-4xl flex-col justify-center px-5 py-12">

                <div className="mb-8 text-center">

                  <div className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500/20 to-blue-500/20 ring-1 ring-violet-400/20">
                    <Sparkles
                      size={30}
                      className="text-violet-300"
                    />
                  </div>

                  <h2 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">
                    What can I help you with?
                  </h2>

                  <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-slate-500">
                    Think, create, analyse, research and build.
                    Let's get to work.
                  </p>

                </div>

                <div className="mx-auto grid w-full max-w-2xl gap-3 md:grid-cols-3">

                  {suggestions.map((suggestion) => {
                    const Icon = suggestion.icon

                    return (
                      <button
                        type="button"
                        key={suggestion.title}
                        onClick={() => setInput(suggestion.title)}
                        className="group rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 text-left transition hover:-translate-y-1 hover:border-violet-400/30 hover:bg-violet-500/[0.055]"
                      >

                        <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-xl bg-violet-500/10 text-violet-300 transition group-hover:bg-violet-500/20">
                          <Icon size={18} />
                        </div>

                        <h3 className="mb-2 text-xs font-semibold text-slate-200">
                          {suggestion.title}
                        </h3>

                        <p className="text-[11px] leading-5 text-slate-500">
                          {suggestion.description}
                        </p>

                      </button>
                    )
                  })}

                </div>

              </div>

            ) : (

              <div className="mx-auto max-w-4xl px-5 py-8">

                {messages.map((message) => (

                  <div
                    key={message.id}
                    className={`mb-8 flex gap-4 ${
                      message.role === 'user'
                        ? 'flex-row-reverse'
                        : 'flex-row'
                    }`}
                  >

                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                        message.role === 'assistant'
                          ? 'bg-gradient-to-br from-violet-500 to-blue-600'
                          : 'bg-white/10'
                      }`}
                    >
                      {message.role === 'assistant' ? (
                        <Sparkles size={17} />
                      ) : (
                        <span className="text-xs font-bold">W</span>
                      )}
                    </div>

                    <div
                      className={`min-w-0 max-w-[85%] ${
                        message.role === 'user'
                          ? 'rounded-2xl rounded-tr-sm border border-white/[0.08] bg-white/[0.055] px-5 py-3'
                          : 'flex-1 pt-1'
                      }`}
                    >

                      {message.role === 'user' ? (
                        <p className="whitespace-pre-wrap text-sm leading-7 text-slate-200">
                          {message.content}
                        </p>
                      ) : message.content ? (
                        <MarkdownMessage content={message.content} />
                      ) : isLoading ? (
                        <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
                          <Loader2
                            size={15}
                            className="animate-spin text-violet-400"
                          />
                          WilliBot is thinking...
                        </div>
                      ) : null}

                    </div>

                  </div>

                ))}

                {isLoading && (
                  <div className="ml-[52px] flex items-center gap-2 text-[11px] text-slate-600">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-violet-400" />
                    Generating response
                  </div>
                )}

              </div>

            )}

          </div>

          {/* ERROR MESSAGE */}

          {errorMessage && (
            <div className="mx-auto w-full max-w-4xl px-5 pb-3">

              <div className="rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3 text-xs text-red-300">
                {errorMessage}
              </div>

            </div>
          )}

          {/* MESSAGE COMPOSER */}

          <div className="shrink-0 px-4 pb-5 pt-3 md:px-8">

            <div className="mx-auto max-w-4xl">

              <form
                onSubmit={sendMessage}
                className="relative rounded-2xl border border-white/[0.10] bg-[#111622]/95 shadow-2xl shadow-black/20 transition focus-within:border-violet-400/30"
              >

                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Message WilliBot..."
                  rows={2}
                  disabled={isLoading}
                  className="max-h-48 min-h-[65px] w-full resize-none bg-transparent px-5 pb-3 pt-5 text-sm leading-6 text-white outline-none placeholder:text-slate-600 disabled:opacity-50"
                />

                <div className="flex items-center justify-between px-3 pb-3">

                  <div className="flex items-center gap-1">

                    <button
                      type="button"
                      className="rounded-lg p-2 text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
                      title="Attach file"
                    >
                      <Paperclip size={17} />
                    </button>

                    <button
                      type="button"
                      className="rounded-lg p-2 text-slate-500 transition hover:bg-white/10 hover:text-slate-200"
                      title="Voice input"
                    >
                      <Mic size={17} />
                    </button>

                    <span className="ml-2 hidden text-[10px] text-slate-600 sm:inline">
                      Shift + Enter for a new line
                    </span>

                  </div>

                  <button
                    type="submit"
                    disabled={!input.trim() || isLoading}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-violet-500 to-blue-600 text-white shadow-lg shadow-violet-900/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-30"
                    title="Send message"
                  >
                    {isLoading ? (
                      <Loader2
                        size={16}
                        className="animate-spin"
                      />
                    ) : (
                      <Send size={16} />
                    )}
                  </button>

                </div>

              </form>

              <p className="mt-3 text-center text-[10px] text-slate-600">
                WilliBot can make mistakes. Verify important information.
              </p>

            </div>

          </div>

        </div>

      </main>

    </div>
  )
}

export default App