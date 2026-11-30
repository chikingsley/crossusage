import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"

describe("ui components", () => {
  it("renders button variants", () => {
    render(
      <>
        <Button>Default</Button>
        <Button variant="outline" size="icon-xs">O</Button>
      </>
    )
    expect(screen.getByRole("button", { name: "Default" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "O" })).toBeInTheDocument()
  })

  it("renders checkbox", () => {
    render(<Checkbox checked={false} onCheckedChange={() => {}} />)
    expect(screen.getByRole("checkbox")).toBeInTheDocument()
  })

  it("renders tooltip content when open", () => {
    render(
      <Tooltip open>
        <TooltipTrigger>Trigger</TooltipTrigger>
        <TooltipContent>Tip</TooltipContent>
      </Tooltip>
    )
    expect(screen.getByText("Tip")).toBeInTheDocument()
  })
})
