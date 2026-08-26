import { PageLayout, SharedLayout } from "./quartz/cfg"
import * as Component from "./quartz/components"

// Explorer normally sorts and labels files by the frontmatter title shown to
// the reader. These files carry numeric filename prefixes that define the book
// order, and the full "Chapter N:" labels wrap awkwardly in the sidebar. Sort
// by slug while keeping shorter labels local to the Explorer.
const ChapterExplorer = () =>
  Component.Explorer({
    mapFn: (node) => {
      const chapter = node.displayName.match(/^Chapter (\d+):\s*(.+)$/)
      if (chapter) {
        node.displayName = `${chapter[1]}. ${chapter[2]}`
        return
      }

      const slug = node.slugSegment ?? ""
      if (slug.startsWith("09-")) {
        node.displayName = "Glossary"
      } else if (slug.startsWith("10-")) {
        node.displayName = "Appendix A"
      } else if (slug.startsWith("11-")) {
        node.displayName = "Appendix B"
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
