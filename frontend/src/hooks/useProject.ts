import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, Project } from "../api/client";

export function useProject(projectId: string | null) {
  const queryClient = useQueryClient();

  const query = useQuery({
    queryKey: ["project", projectId],
    queryFn: () => api.getProject(projectId!),
    enabled: !!projectId,
  });

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["project", projectId] });

  const setProject = (project: Project) => {
    queryClient.setQueryData(["project", projectId], project);
  };

  return { ...query, invalidate, setProject };
}

export function useCreateProject() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: api.createProject,
    onSuccess: (project) => {
      queryClient.setQueryData(["project", project.id], project);
    },
  });
}
