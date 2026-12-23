import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'
import CodeMirror from '@uiw/react-codemirror'

const PLAIN = ['text', 'markdown', 'md', 'plain']
export default function CodeEditor({ value, onChange, language, readOnly, label }: { value: string; onChange: (v: string) => void; language: string; readOnly?: boolean; label: string }) {
  const extensions = language === 'python' ? [python()] : ['javascript', 'typescript', 'js', 'ts', 'jsx', 'tsx'].includes(language) ? [javascript({ jsx: true, typescript: language.startsWith('t') })] : []
  return (
    <div className="editor">
      <CodeMirror value={value} onChange={onChange} extensions={extensions} readOnly={readOnly} aria-label={label} indentWithTab={false}
        basicSetup={{ foldGutter: false, lineNumbers: !PLAIN.includes(language), highlightActiveLine: !readOnly }} />
    </div>
  )
}
