import { createContext } from 'react'

/** The size a Button takes when it is not given one. The staff console sets it to compact. */
export const ButtonSizeContext = createContext<'md' | 'sm'>('md')
