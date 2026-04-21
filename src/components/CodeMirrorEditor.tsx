/**
 * CodeMirror YAML 编辑器组件
 * 仅在客户端渲染，支持 YAML 语法高亮和暗色主题
 */
'use client';

import React from 'react';
import CodeMirror from '@uiw/react-codemirror';
import { yaml } from '@codemirror/lang-yaml';
import { oneDark } from '@codemirror/theme-one-dark';

interface CodeMirrorEditorProps {
  value: string;
  onChange: (value: string) => void;
  height?: string;
  readOnly?: boolean;
}

export default function CodeMirrorEditor({ value, onChange, height = '600px', readOnly = false }: CodeMirrorEditorProps) {
  return (
    <CodeMirror
      value={value}
      height={height}
      extensions={[yaml()]}
      theme={oneDark}
      onChange={onChange}
      readOnly={readOnly}
      basicSetup={{
        lineNumbers: true,
        highlightActiveLine: true,
        bracketMatching: true,
        foldGutter: true,
        autocompletion: true,
      }}
    />
  );
}
