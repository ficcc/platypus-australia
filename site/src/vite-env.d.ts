/// <reference types="vite/client" />
declare module 'virtual:heard' {
  const heard: import('../../shared/heard.ts').HeardFile;
  export default heard;
}
