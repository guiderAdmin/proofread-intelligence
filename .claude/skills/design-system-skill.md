---
name: design-system
version: 2.1.0
description: Comprehensive design system for UI components, patterns, and visual identity across the ProofDesk platform
---

This skill provides a complete design system for the ProofDesk Next.js application, encompassing:

1. **Visual Design Language**: Color system, typography, and visual hierarchy
2. **Component Library**: Reusable UI components with consistent behavior
3. **Interaction Patterns**: User interaction flows and micro-interactions
4. **Layout System**: Responsive grid and spacing systems
5. **Accessibility Standards**: WCAG-compliant components and interactions

The design system is built with:
- Atomic design methodology (atoms → molecules → organisms → templates)
- Component-driven development approach
- Accessibility-first implementation
- Tailwind CSS utility-first architecture

### Core Design Tokens

**Color System**:
```css
/* Primary Brand */
-brand-50: #eff6ff
-brand-100: #dbeafe
-brand-200: #bfdbfe
-brand-300: #93c5fd
-brand-400: #60a5fa
-brand-500: #3b82f6
-brand-600: #2563eb
-brand-700: #1d4ed8
-brand-800: #1e40af
-brand-900: #1e3a8a

/* Semantic Colors */
-success-500: #10b981
-warning-500: #f59e0b
-error-500: #ef4444
-info-500: #3b82f6

/* Neutral Scale */
-slate-50: #f8fafc
-slate-100: #f1f5f9
-slate-200: #e2e8f0
-slate-300: #cbd5e1
-slate-400: #94a3b8
-slate-500: #64748b
-slate-600: #475569
-slate-700: #334155
-slate-800: #1e293b
-slate-900: #0f172a
```

**Typography System**:
```css
/* Font Families */
-font-sans: 'Inter', system-ui, sans-serif;
-font-mono: 'JetBrains Mono', 'Courier New', monospace;

/* Font Sizes */
-text-xs: 0.75rem; /* 12px */
-text-sm: 0.875rem; /* 14px */
-text-base: 1rem; /* 16px */
-text-lg: 1.125rem; /* 18px */
-text-xl: 1.25rem; /* 20px */
-text-2xl: 1.5rem; /* 24px */
-text-3xl: 1.875rem; /* 30px */
-text-4xl: 2.25rem; /* 36px */

/* Line Heights */
-leading-tight: 1.25;
-leading-normal: 1.5;
-leading-relaxed: 1.75;
```

**Spacing System**:
```css
/* Base unit: 0.25rem (4px) */
-space-0: 0;
-space-1: 0.25rem; /* 4px */
-space-2: 0.5rem; /* 8px */
-space-3: 0.75rem; /* 12px */
-space-4: 1rem; /* 16px */
-space-6: 1.5rem; /* 24px */
-space-8: 2rem; /* 32px */
-space-12: 3rem; /* 48px */
-space-16: 4rem; /* 64px */
```

### Component Library

**Base Components**:
- **Button**: Primary, secondary, outline, ghost variants with hover states
- **Input**: Text inputs, textareas, selects with validation states
- **Card**: Content containers with consistent shadowing and borders
- **Modal/Panel**: Overlay components with backdrop blur
- **Badge**: Status indicators and labels
- **Avatar**: User profile images and initials

**PDF-Specific Components**:
- **Canvas Container**: Page viewer with zoom and pan support
- **Annotation Tools**: Circle, square, highlight tools with drawing capabilities
- **Page Navigation**: Previous/next page controls with progress indicators
- **Toolbar**: Contextual toolbars with state persistence

**Layout Components**:
- **Sidebar**: Collapsible navigation with responsive behavior
- **Header**: Application header with user controls
- **Content Area**: Main content wrapper with scrolling
- **Footer**: Application footer with status information

### Design Patterns

**Page Layout Pattern**:
```
[Header]
┌─────────────────────────────────────────────┐
│ [Sidebar]                                 │
│ +------------------------------------+     │
│ | Content Area                      |     │
│ | +-------------------------------+ |     │
│ | | Canvas Viewport             | |     │
│ | | (PDF Viewer)               | |     │
│ | +-------------------------------+ |     │
│ | [Toolbar]                   |     │
│ +------------------------------------+     │
│ [Footer]                                 │
└─────────────────────────────────────────────┘
```

**Navigation Pattern**:
- Breadcrumbnavigation for document hierarchy
- Context-sensitive sidebar with issue tracking
- Progress indicators for multi-step workflows

**Data Display Pattern**:
- Issue cards with status badges and actions
- Annotation lists with metadata
- Search results with preview thumbnails

**Form Pattern**:
- Inline editing with validation feedback
- Comment composition with rich text support
- Multi-step wizards with progress tracking

### Component States

Each component follows a consistent state pattern:

**Base State**: Clean, neutral appearance
**Hover State**: Subtle background or border changes
**Active/Pressed**: Color inversion and shadow emphasis
**Disabled State**: Reduced opacity and cursor changes
**Focus State**: Visible outline with brand color
**Error State**: Border in error color with helper text
**Loading State**: Spinner or skeleton placeholders

### Animation & Motion

**Micro-interactions**:
- Button press scaling (0.98)
- Card hover lift (translateY: -2px)
- Modal enter/exit (opacity + transform)
- Progress bar animations

**Transition Properties**:
```css
transition-all: 150ms cubic-bezier(0.4, 0, 0.2, 1);
transition-transform: 200ms cubic-bezier(0.4, 0, 0.2, 1);
```

### Accessibility

**Keyboard Navigation**:
- Tab order follows visual hierarchy
- Arrow keys for navigation and selection
- Escape to close modals
- Enter/Space to activate controls

**Screen Reader Support**:
- Proper ARIA labels and roles
- Descriptive text for icons
- State announcements for dynamic content

**Color Contrast**:
- All text meets WCAG AA standards (4.5:1)
- Interactive elements have clear focus indicators
- Success, warning, and error states are color-coded

### Implementation Guidelines

**Component Structure**:
```jsx
const ComponentName = ({ prop1, prop2 }) => {
  // Props are validated with TypeScript
  // Default values are provided
  // State is managed locally or through props
  
  return (
    <div className={styles.container}>
      {/* Component content */}
    </div>
  );
};
```

**File Structure**:
```
src/
├── components/
│   ├── atoms/          // Basic UI elements
│   ├── molecules/      // Component combinations
│   ├── organisms/      // Page-level components
│   └── templates/      // Page layouts
├── hooks/              // Custom React hooks
├── utils/              // Helper functions
├── styles/             // Component styles
└── tokens/            // Design tokens
```

### Usage Examples

**Import Pattern**:
```jsx
import { Button, Input, Card } from '@/components';

const MyComponent = () => {
  return (
    <Card>
      <Button variant="primary">Click me</Button>
      <Input placeholder="Enter text" />
    </Card>
  );
};
```

This design system ensures consistency across the ProofDesk platform while allowing flexibility for custom implementations where needed. It promotes maintainability, accessibility, and a cohesive user experience throughout the application.

### Quality Assurance

The design system includes:
- Automated style linting with Tailwind CSS
- Component testing with testing-library/react
- Visual regression testing for UI changes
- Accessibility testing with axe-core

### Integration

The design system integrates with:
- React component library
- Tailwind CSS configuration
- Theme providers for dark/light modes
- Documentation generators

This comprehensive design system provides the foundation for building a professional, accessible, and maintainable ProofDesk application that delivers exceptional user experiences.