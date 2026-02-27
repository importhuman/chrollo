# UI Analysis Observations - 2026-02-16

## Current Views Analyzed

### 1. Library Grid View
- Book cards display: image, title (h3), author, reading status badge, genres count, tags count
- Placeholder images for books without covers (shows generic placeholder)
- Genres and tags shown as counts only: "1 GENRES", "2 TAGS" - doesn't show actual values
- Reading status badges: "ABANDONED", "TO BE READ", "READ"
- Book titles use heading elements (good for accessibility)

### 2. Library List View
- Similar to grid with horizontal layout
- Shows: checkbox, image, title, author, reading status, genres, tags

### 3. Assistant View (Chat)
- Welcome message: "How can I help you today?"
- Prompt input textbox (multiline)
- "Attach images" button with 📎 icon
- "Send message" button with ✈️ icon
- Hint text: "Text-only prompts are supported—send a question whenever you like."

### 4. Sidebar
- "Start new conversation" button (＋)
- View toggle: Unified / Assistant / Library buttons
- Conversation list (shows "💬" icon + conversation ID)
- Toggle theme button (→ icon)
- Expand/collapse functionality

### 5. Unified View
- Shows both chat (left ~66%) and library (right ~34%)
- Library panel has border separator

## Visual/UX Issues Identified

### High Priority
1. **Genre/Tag Display** - Only shows counts, not actual values (e.g., "1 GENRES" instead of "non-fiction")
2. **Placeholder Covers** - Generic placeholder served by backend (200 OK) shows as broken image; backend needs to return 404 for missing covers OR frontend needs a different detection mechanism
3. **Missing Book Details** - Can't see ISBN, notes, or metadata details from grid/list view

### Medium Priority
4. **View Mode Toggle** - Labels "Assistant view" / "Library view" / "Unified view" may be confusing; consider icons or different terminology
5. **Empty State** - Not tested; need to verify what shows when library has no books
6. **Responsive Behavior** - Library panel hidden on smaller screens in unified mode

### Low Priority
7. **Conversation List** - Shows only ID, no preview of conversation content
8. **Reading Status Colors** - Only uppercase text, no color coding for quick scanning

## Components That Work Well
- Theme toggle with smooth transitions (recently fixed)
- Grid/list view toggle
- Book cards with hover states (implied)
- Accessibility: headings for titles, semantic HTML
- Responsive sidebar collapse

## Suggestions for Future Improvements
1. Show actual genre/tag names instead of counts
2. Generate meaningful placeholder covers (e.g., first letter of title on gradient)
3. Add book detail modal or expandable card for metadata
4. Add color coding for reading status badges
5. Show conversation preview text instead of just ID
6. Add empty state design for library with call-to-action

---
TODOs:

1. Make the UI more interactive. Currently, the unified view and views in general are hardcoded to the viewport. Make it so that when the Network tab is opened, for instance, the screen reacts and the view gets compressed so that the library view in the unified view does not get hidden entirely. Similarly, when the window size decreases, or when the network tab is further expanded, or the console is expanded, the screen size of the views should adjust accordingly. -> DONE
2. In addition to the first point, in the unified view, the size of the assistant view and the library view should be interactive and adjustable via a two headed arrow that appears when you hover on the interface between the two views to as per the preference of the user. This view size preference should be saved in local storage in the browser. -> PENDING (not implemented)
3. The UI should support phones as well. On mobile, there will not be a unified view. There will only be the assistant and the library views, and the user would have to toggle them via the sidebar. I have checked the UI on the browser for smaller screens, and it looks to be functional, so it's not completely broken on the phone. We will make further changes as required later. -> DONE - Unified disabled on mobile, auto-switch from unified to assistant
4. Currently, the only way to make changes to the library is by interacting with the Assistant view. We want to change that so that the user can interact with the library view either in the unified view or in the standalone library view. To facilitate this, we will have an edit mode visible in the library where users can change the title, author, or any other details of the book. They can edit the notes as well. The APIs to do this should already exist. We will need to reconfirm before making any backend changes, in case we need some additional functionality from the backend side. -> SKIPPED - Complex feature requiring new modal component and API integration; can be revisited later.
5. from the future improvements suggestions we will pick:
    1. Showing the actual names for placeholder covers -> SKIPPED - use emoji/placeholder image
    2. We will try to showcase the title of the book itself in the grid view, if possible -> DONE
    3. If the title appears too long, we will cut it short and show it as 'The Monk Who...'
    4. Book detail modal will be made an expandable card, so clicking on a book loads up more details for it -> PENDING
    5. Add colors for the default reading statuses. -> DONE
    6. Conversation preview text - We will need a separate flow for this to call the LLM to generate a conversation summary based on the first message. Low priority, add as P3 item in existing tech debt doc.
    7. Empty state design for library with call to action - Note down the current behaviour and UI first. Add as p3 tech debt.
6. When we are attaching images, those images should be available as small thumbnails both before sending the message and after sending the message as well within the conversation. Instead of the plain icon for sending messages, we should be using a right-side arrow icon. -> DONE - Changed send icon to →
7. Instead of the current light and dark themed colors, we will try and find and implement colors from popular existing themes.