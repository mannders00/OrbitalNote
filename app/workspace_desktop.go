//go:build !android && !ios

package main

import (
	"log"
	"os"
	"path/filepath"

	"github.com/mannders00/OrbitalNote/internal/workspace"
	"github.com/wailsapp/wails/v3/pkg/application"
)

func chooseWorkspacePath() (string, error) {
	return application.Get().Dialog.OpenFile().CanChooseDirectories(true).CanChooseFiles(false).PromptForSingleSelection()
}

func openInitialWorkspace(s *workspace.Service) error {
	if len(os.Args) > 1 {
		folder, err := filepath.Abs(os.Args[1])
		if err != nil {
			return err
		}
		if _, err := s.Open(folder); err != nil {
			return err
		}
		if err := rememberWorkspace(folder); err != nil {
			log.Printf("Could not remember workspace: %v", err)
		}
		return nil
	}
	if folder := lastWorkspace(); folder != "" {
		if _, err := s.Open(folder); err != nil {
			log.Printf("Last workspace is unavailable: %v", err)
		}
	}
	return nil
}
