import { PageLayout, SharedLayout } from "./quartz/cfg"
import * as Component from "./quartz/components"

// Numeric filename prefixes define the book order without appearing in the
// reader-facing titles. Sort by slug so the sidebar runs in reading order, and
// label each entry with the exact text Book/index.md uses for it, so the
// Explorer and the landing page read as one table of contents. Frontmatter
// titles differ from these on purpose (several carry a subtitle for the page
// header), so the labels are set here rather than inherited.
//
// The label table has to live INSIDE mapFn. Quartz serializes mapFn and sortFn
// to strings and evaluates them in the browser, so a module-level constant is
// not in scope there and the Explorer dies on a ReferenceError. A local build
// will not catch it; the failure only shows in the rendered sidebar.
const ChapterExplorer = () =>
  Component.Explorer({
    mapFn: (node) => {
      const labels: Record<string, string> = {
        "00-": "Agents Need a Target",
        "01-": "The Code Looked Right",
        "02-": "State Types Hold Data and Rules",
        "03-": "Boundaries Decide Who Waits",
        "04-": "Method Kinds Carry the Contract",
        "05-": "Races and Deadlocks",
        "06-": "Work Survives Interruption",
        "07-": "What the Framework Leaves to You",
        "09-": "Glossary",
        "10-": "Appendix A: One-Page Runtime Contract",
        "11-": "Appendix B: Building an App With an Agent",
      }
      const label = labels[(node.slugSegment ?? "").slice(0, 3)]
      if (label) {
        node.displayName = label
      }
    },
    sortFn: (a, b) => {
      if (a.isFolder !== b.isFolder) {
        return a.isFolder ? -1 : 1
      }

      return a.slugSegment.localeCompare(b.slugSegment, undefined, {
        numeric: true,
        sensitivity: "base",
      })
    },
  })

// components shared across all pages
export const sharedPageComponents: SharedLayout = {
  head: Component.Head(),
  header: [],
  afterBody: [],
  // Absolute URLs on purpose: this site is served from a project subpath
  // (mtrifiro.github.io/reboot-primer), where root-relative links like
  // "/Foo" would resolve against the domain root and 404.
  footer: Component.Footer({
    links: {
      Reboot: "https://reboot.dev",
      Source: "https://github.com/mtrifiro/reboot-primer",
      "Built with Quartz": "https://quartz.jzhao.xyz",
    },
  }),
}

// components for pages that display a single page (e.g. a single note)
export const defaultContentPageLayout: PageLayout = {
  beforeBody: [
    Component.ConditionalRender({
      component: Component.Breadcrumbs(),
      condition: (page) => page.fileData.slug !== "index",
    }),
    Component.ConditionalRender({
      component: Component.ArticleTitle(),
      condition: (page) => page.fileData.slug !== "index",
    }),
    Component.ConditionalRender({
      component: Component.ContentMeta(),
      condition: (page) => page.fileData.slug !== "index",
    }),
    Component.ConditionalRender({
      component: Component.TagList(),
      condition: (page) => page.fileData.slug !== "index",
    }),
  ],
  left: [
    Component.PageTitle(),
    Component.MobileOnly(Component.Spacer()),
    Component.Flex({
      components: [
        {
          Component: Component.Search(),
          grow: true,
        },
        { Component: Component.Darkmode() },
        { Component: Component.ReaderMode() },
      ],
    }),
    ChapterExplorer(),
  ],
  right: [
    // Graph intentionally omitted. This book is eleven chapters read in order,
    // linked only from the landing page, so the graph renders a hub and spokes
    // that tell the reader nothing. Restore with Component.Graph() if the
    // content ever becomes a real network of notes.
    Component.DesktopOnly(Component.TableOfContents()),
    Component.Backlinks(),
  ],
}

// components for pages that display lists of pages  (e.g. tags or folders)
export const defaultListPageLayout: PageLayout = {
  beforeBody: [Component.Breadcrumbs(), Component.ArticleTitle(), Component.ContentMeta()],
  left: [
    Component.PageTitle(),
    Component.MobileOnly(Component.Spacer()),
    Component.Flex({
      components: [
        {
          Component: Component.Search(),
          grow: true,
        },
        { Component: Component.Darkmode() },
      ],
    }),
    ChapterExplorer(),
  ],
  right: [],
}
