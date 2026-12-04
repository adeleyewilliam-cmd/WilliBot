
import { useCallback, useEffect, useState } from 'react'
import {
  FolderOpen,
  Search,
  FileCode2,
  RefreshCw,
  X,
  ChevronRight,
  Loader2,
  AlertCircle,
  Code2,
} from 'lucide-react'

const API = 'http://127.0.0.1:8000'

type ProjectFile = {
  path: string
  name?: string
  type?: string
}

type SearchResult = {
  path: string
  line: number
  text: string
}

type FileContent = {
  path?: string
  content?: string
  text?: string
}

export default function ProjectExplorer() {
  const [isOpen, setIsOpen] = useState(false)
  const [projectPath, setProjectPath] = useState('')
  const [pathInput, setPathInput] = useState('')
  const [files, setFiles] = useState<ProjectFile[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [searchResults, setSearchResults] = useState<SearchResult[]>([])
  const [selectedFile, setSelectedFile] = useState('')
  const [fileContent, setFileContent] = useState('')
  const [targetLine, setTargetLine] = useState<number | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [activeTab, setActiveTab] = useState<'files' | 'search'>('files')

  const request = useCallback(async (url: string, options?: RequestInit) => {
    const response = await fetch(`${API}${url}`, options)

    if (!response.ok) {
      const message = await response.text()
      throw new Error(message || `Request failed: ${response.status}`)
    }

    return response.json()
  }, [])

  // Load the currently selected workspace
  const loadStatus = useCallback(async () => {
    try {
      const data = await request('/api/project/status')

      const path =
        data.workspace_path ||
        data.project_path ||
        data.path ||
        ''

      if (path) {
        setProjectPath(path)
        setPathInput(path)
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load project status'
      )
    }
  }, [request])

  // Load project files
  const loadTree = useCallback(async () => {
    setLoading(true)
    setError('')

    try {
      const data = await request('/api/project/tree')

      const entries = Array.isArray(data)
        ? data
        : data.files || data.items || data.tree || []

      setFiles(
        entries.map((item: string | ProjectFile) =>
          typeof item === 'string'
            ? { path: item }
            : item
        )
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load project files'
      )
    } finally {
      setLoading(false)
    }
  }, [request])

  // Select a project directory
  const selectProject = async () => {
    if (!pathInput.trim()) {
      setError('Enter a project folder path.')
      return
    }

    setLoading(true)
    setError('')
    setSelectedFile('')
    setFileContent('')
    setTargetLine(null)

    try {
      await request('/api/project/select', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: pathInput.trim() }),
      })

      setProjectPath(pathInput.trim())
      await loadTree()
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not select project'
      )
    } finally {
      setLoading(false)
    }
  }

  // Search project source files and flatten individual matching lines
  const searchFiles = async () => {
    if (!searchQuery.trim()) return

    setLoading(true)
    setError('')
    setActiveTab('search')
    setSearchResults([])

    try {
      const data = await request(
        `/api/project/search?q=${encodeURIComponent(searchQuery.trim())}`
      )

      const fileResults = Array.isArray(data)
        ? data
        : data.results || data.matches || []

      const flattenedResults: SearchResult[] = fileResults.flatMap(
        (file: any) =>
          (file.hits || []).map((hit: any) => ({
            path: file.path,
            line: hit.line,
            text: hit.text,
          }))
      )

      setSearchResults(flattenedResults)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Search failed'
      )
    } finally {
      setLoading(false)
    }
  }

  // Open a file, optionally targeting a specific line
  const openFile = async (path: string, line?: number) => {
    setLoading(true)
    setError('')
    setSelectedFile(path)
    setTargetLine(line ?? null)

    try {
      const data: FileContent = await request(
        `/api/project/file?path=${encodeURIComponent(path)}`
      )

      setFileContent(data.content ?? data.text ?? '')
    } catch (err) {
      setFileContent('')
      setError(
        err instanceof Error
          ? err.message
          : 'Could not open file'
      )
    } finally {
      setLoading(false)
    }
  }

  // Load workspace status whenever Project Explorer opens
  useEffect(() => {
    if (isOpen) {
      loadStatus()
    }
  }, [isOpen, loadStatus])

  // Automatically scroll to the selected search-result line
  useEffect(() => {
    if (!targetLine || !fileContent) return

    const element = document.getElementById(
      `code-line-${targetLine}`
    )

    element?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    })
  }, [targetLine, fileContent])

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-gray-300 hover:bg-white/10 hover:text-white transition"
      >
        <FolderOpen size={17} />
        <span>Project Explorer</span>
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="flex h-[85vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#10131d] shadow-2xl">

            {/* Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-blue-500/15 p-2 text-blue-400">
                  <Code2 size={20} />
                </div>
                <div>
                  <h2 className="font-semibold text-white">
                    Project Explorer
                  </h2>
                  <p className="text-xs text-gray-500">
                    Explore and inspect your source code
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            {/* Project selection */}
            <div className="flex flex-col gap-3 border-b border-white/10 p-4 sm:flex-row">
              <input
                value={pathInput}
                onChange={(e) => setPathInput(e.target.value)}
                placeholder="Enter project folder path..."
                className="min-w-0 flex-1 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm text-white outline-none focus:border-blue-500"
              />

              <button
                type="button"
                onClick={selectProject}
                disabled={loading}
                className="flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
              >
                <FolderOpen size={16} />
                Select Project
              </button>

              <button
                type="button"
                onClick={loadTree}
                disabled={loading}
                className="rounded-lg border border-white/10 px-3 py-2 text-gray-300 hover:bg-white/10"
                title="Refresh files"
              >
                <RefreshCw size={17} />
              </button>
            </div>

            {/* Workspace path */}
            {projectPath && (
              <div className="border-b border-white/10 px-5 py-2 text-xs text-gray-500">
                Workspace:{' '}
                <span className="text-gray-300">{projectPath}</span>
              </div>
            )}

            {/* Search */}
            <div className="flex gap-2 border-b border-white/10 p-4">
              <div className="flex flex-1 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3">
                <Search size={16} className="text-gray-500" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') searchFiles()
                  }}
                  placeholder="Search code in your project..."
                  className="w-full bg-transparent py-2 text-sm text-white outline-none"
                />
              </div>

              <button
                type="button"
                onClick={searchFiles}
                disabled={loading}
                className="rounded-lg bg-white/10 px-4 text-sm text-white hover:bg-white/20 disabled:opacity-50"
              >
                Search
              </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-white/10 px-4">
              <button
                type="button"
                onClick={() => setActiveTab('files')}
                className={`border-b-2 px-4 py-3 text-sm ${
                  activeTab === 'files'
                    ? 'border-blue-500 text-blue-400'
                    : 'border-transparent text-gray-500'
                }`}
              >
                Project Files ({files.length})
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('search')}
                className={`border-b-2 px-4 py-3 text-sm ${
                  activeTab === 'search'
                    ? 'border-blue-500 text-blue-400'
                    : 'border-transparent text-gray-500'
                }`}
              >
                Search Results ({searchResults.length})
              </button>
            </div>

            {/* Main content */}
            <div className="flex min-h-0 flex-1">

              {/* Left panel */}
              <div className="w-full overflow-y-auto border-r border-white/10 md:w-[320px]">

                {loading && (
                  <div className="flex items-center gap-2 p-4 text-sm text-gray-400">
                    <Loader2 size={16} className="animate-spin" />
                    Loading...
                  </div>
                )}

                {error && (
                  <div className="m-3 flex gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                    <AlertCircle size={17} className="shrink-0" />
                    <span>{error}</span>
                  </div>
                )}

                {/* Project files */}
                {!loading && activeTab === 'files' && (
                  <div className="p-2">
                    {files.length === 0 ? (
                      <p className="p-4 text-sm text-gray-500">
                        No project files loaded. Select a project folder first.
                      </p>
                    ) : (
                      files.map((file, index) => (
                        <button
                          type="button"
                          key={`${file.path}-${index}`}
                          onClick={() => openFile(file.path)}
                          className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition ${
                            selectedFile === file.path
                              ? 'bg-blue-500/15 text-blue-300'
                              : 'text-gray-400 hover:bg-white/5 hover:text-white'
                          }`}
                        >
                          <FileCode2 size={16} />
                          <span className="min-w-0 flex-1 truncate">
                            {file.name || file.path}
                          </span>
                          <ChevronRight size={14} />
                        </button>
                      ))
                    )}
                  </div>
                )}

                {/* Search results */}
                {!loading && activeTab === 'search' && (
                  <div className="p-2">
                    {searchResults.length === 0 ? (
                      <p className="p-4 text-sm text-gray-500">
                        No search results yet.
                      </p>
                    ) : (
                      searchResults.map((result, index) => (
                        <button
                          type="button"
                          key={`${result.path}-${result.line}-${index}`}
                          onClick={() =>
                            openFile(result.path, result.line)
                          }
                          className="w-full rounded-lg p-3 text-left hover:bg-white/5"
                        >
                          <div className="truncate text-sm text-blue-300">
                            {result.path}
                          </div>

                          <div className="mt-1 text-xs text-blue-400">
                            Line {result.line}
                          </div>

                          <p className="mt-1 line-clamp-2 text-xs text-gray-400">
                            {result.text}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              {/* File viewer */}
              <div className="hidden min-w-0 flex-1 flex-col md:flex">
                <div className="border-b border-white/10 px-4 py-3 text-sm text-gray-400">
                  {selectedFile || 'Select a file to inspect'}
                </div>

                <div className="flex-1 overflow-auto bg-[#0b0e15] p-4">
                  {selectedFile ? (
                    <pre className="text-xs leading-6 text-gray-300">
                      <code>
                        {fileContent
                          .split('\n')
                          .map((line, index) => (
                            <div
                              key={index}
                              id={`code-line-${index + 1}`}
                              className={`flex ${
                                targetLine === index + 1
                                  ? 'bg-blue-500/20 border-l-2 border-blue-400'
                                  : ''
                              }`}
                            >
                              <span className="mr-5 inline-block w-10 shrink-0 select-none text-right text-gray-600">
                                {index + 1}
                              </span>

                              <span className="whitespace-pre">
                                {line || ' '}
                              </span>
                            </div>
                          ))}
                      </code>
                    </pre>
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-gray-600">
                      <div className="text-center">
                        <FileCode2
                          size={36}
                          className="mx-auto mb-3 opacity-40"
                        />
                        Choose a source file to view its contents.
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between border-t border-white/10 px-5 py-3 text-xs text-gray-500">
              <span>WilliBot Project Intelligence</span>
              <span>Read-only mode</span>
            </div>

          </div>
        </div>
      )}
    </>
  )
}
